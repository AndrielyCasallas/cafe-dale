package handlers

import (
	"net/http"
	"strconv"
	"strings"
	"time"

	"cafe-trazabilidad/internal/middleware"
	"cafe-trazabilidad/internal/models"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type harvestRequest struct {
	CodigoCosecha   string  `json:"codigo_cosecha" binding:"required"`
	FincaID         uint    `json:"finca_id" binding:"required"`
	ProductorID     uint    `json:"productor_id"`
	IntermediarioID *uint   `json:"intermediario_id"`
	Variedad        string  `json:"variedad" binding:"required"`
	Proceso         string  `json:"proceso" binding:"required"`
	PesoInicialKG   float64 `json:"peso_inicial_kg" binding:"required,gt=0"`
	FechaInicio     string  `json:"fecha_inicio"`
}

type harvestDetailResponse struct {
	models.HarvestResponse
	TrazabilidadPrecios []models.PriceResponse `json:"trazabilidad_precios"`
}

// ListHarvests godoc
// @Summary Listar cosechas
// @Tags cosechas
// @Produce json
// @Param region_id query int false "Filtrar por región"
// @Param fase_actual query int false "Filtrar por fase"
// @Param estado query string false "Filtrar por estado"
// @Success 200 {array} models.HarvestResponse
// @Failure 500 {object} map[string]string
// @Security BearerAuth
// @Router /api/cosechas [get]
func (h *Handler) ListHarvests(c *gin.Context) {
	query := h.scopedHarvestQuery(c)
	if region := c.Query("region_id"); region != "" {
		regionID, err := strconv.ParseUint(region, 10, 64)
		if err != nil || regionID == 0 {
			respondError(c, http.StatusBadRequest, "region_id inválido")
			return
		}
		query = query.Where("fincas.region_id = ?", regionID)
	}
	if phase := c.Query("fase_actual"); phase != "" {
		phaseNumber, err := strconv.ParseUint(phase, 10, 8)
		if err != nil || phaseNumber < 1 || phaseNumber > 6 {
			respondError(c, http.StatusBadRequest, "fase_actual debe estar entre 1 y 6")
			return
		}
		query = query.Where("cosechas.fase_actual = ?", phaseNumber)
	}
	if state := c.Query("estado"); state != "" {
		if state != models.StatusEnProceso && state != models.StatusDisponibleVenta &&
			state != models.StatusExportado && state != models.StatusEntregado {
			respondError(c, http.StatusBadRequest, "estado inválido")
			return
		}
		query = query.Where("cosechas.estado = ?", state)
	}
	var harvests []models.Harvest
	if err := query.Order("cosechas.id DESC").Find(&harvests).Error; err != nil {
		respondError(c, http.StatusInternalServerError, "no se pudieron consultar las cosechas")
		return
	}
	responses := make([]models.HarvestResponse, 0, len(harvests))
	for _, harvest := range harvests {
		responses = append(responses, models.ToHarvestResponse(harvest))
	}
	c.JSON(http.StatusOK, responses)
}

// GetHarvest godoc
// @Summary Consultar cosecha completa
// @Tags cosechas
// @Produce json
// @Param id path int true "ID de cosecha"
// @Success 200 {object} harvestDetailResponse
// @Failure 404 {object} map[string]string
// @Security BearerAuth
// @Router /api/cosechas/{id} [get]
func (h *Handler) GetHarvest(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	var harvest models.Harvest
	err := h.scopedHarvestQuery(c).
		Preload("Finca.Region").
		Preload("Productor").
		Preload("Intermediario").
		Preload("Fases", func(db *gorm.DB) *gorm.DB { return db.Order("numero_fase ASC") }).
		Preload("Fases.Evidencias", func(db *gorm.DB) *gorm.DB { return db.Order("created_at ASC") }).
		Preload("Precios", func(db *gorm.DB) *gorm.DB { return db.Order("fecha_transaccion ASC") }).
		First(&harvest, id).Error
	if err != nil {
		databaseError(c, err, "no se pudo consultar la cosecha")
		return
	}
	priceResponses := make([]models.PriceResponse, 0, len(harvest.Precios))
	for _, price := range harvest.Precios {
		priceResponses = append(priceResponses, models.ToPriceResponse(price))
	}
	harvest.Precios = nil
	c.JSON(http.StatusOK, harvestDetailResponse{
		HarvestResponse:     models.ToHarvestResponse(harvest),
		TrazabilidadPrecios: priceResponses,
	})
}

// CreateHarvest godoc
// @Summary Crear cosecha e inicializar fase 1
// @Tags cosechas
// @Accept json
// @Produce json
// @Param cosecha body harvestRequest true "Datos de cosecha"
// @Success 201 {object} models.HarvestResponse
// @Failure 400 {object} map[string]string
// @Security BearerAuth
// @Router /api/cosechas [post]
func (h *Handler) CreateHarvest(c *gin.Context) {
	var req harvestRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, "datos de cosecha inválidos: "+err.Error())
		return
	}
	var actor models.User
	if err := h.DB.First(&actor, userID(c)).Error; err != nil {
		databaseError(c, err, "no se pudo consultar el usuario")
		return
	}
	if actor.Rol != models.RoleProductor && actor.Rol != models.RoleAdmin {
		respondError(c, http.StatusForbidden, "solo un productor o administrador puede crear cosechas")
		return
	}
	if actor.Rol == models.RoleProductor {
		req.ProductorID = actor.ID
	}
	if req.ProductorID == 0 {
		respondError(c, http.StatusBadRequest, "productor_id es obligatorio")
		return
	}
	var producer models.User
	if err := h.DB.Where("id = ? AND rol = ? AND activo = ?", req.ProductorID, models.RoleProductor, true).First(&producer).Error; err != nil {
		databaseError(c, err, "productor inválido")
		return
	}
	var farm models.Farm
	if err := h.DB.First(&farm, req.FincaID).Error; err != nil {
		databaseError(c, err, "finca inválida")
		return
	}
	if farm.ProductorID != producer.ID || (actor.Rol != models.RoleAdmin && actor.RegionID != nil && farm.RegionID != *actor.RegionID) {
		respondError(c, http.StatusForbidden, "la finca no pertenece al productor o región autorizados")
		return
	}
	if req.IntermediarioID != nil {
		var intermediary models.User
		if err := h.DB.Where("id = ? AND rol = ? AND activo = ?", *req.IntermediarioID, models.RoleIntermediario, true).First(&intermediary).Error; err != nil {
			databaseError(c, err, "intermediario inválido")
			return
		}
	}
	startDate := time.Now().UTC().Truncate(24 * time.Hour)
	if req.FechaInicio != "" {
		parsed, err := time.Parse("2006-01-02", req.FechaInicio)
		if err != nil {
			respondError(c, http.StatusBadRequest, "fecha_inicio debe tener formato YYYY-MM-DD")
			return
		}
		startDate = parsed
	}
	harvest := models.Harvest{
		CodigoCosecha: strings.TrimSpace(req.CodigoCosecha), FincaID: farm.ID, ProductorID: producer.ID,
		IntermediarioID: req.IntermediarioID, Variedad: strings.TrimSpace(req.Variedad), Proceso: strings.TrimSpace(req.Proceso),
		PesoInicialKG: req.PesoInicialKG, PesoActualKG: req.PesoInicialKG, FaseActual: 1,
		NombreFaseActual: models.PhaseNames[0], Estado: models.StatusEnProceso, FechaInicio: startDate,
	}
	err := h.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&harvest).Error; err != nil {
			return err
		}
		weight := req.PesoInicialKG
		phase := models.Phase{
			CosechaID: harvest.ID, NumeroFase: 1, NombreFase: models.PhaseNames[0],
			ResponsableID: producer.ID, FechaInicio: time.Now().UTC(), PesoEntradaKG: &weight,
		}
		return tx.Create(&phase).Error
	})
	if err != nil {
		if duplicateKey(err) {
			respondError(c, http.StatusConflict, "el código de cosecha ya existe")
			return
		}
		respondError(c, http.StatusInternalServerError, "no se pudo crear la cosecha")
		return
	}
	c.JSON(http.StatusCreated, models.ToHarvestResponse(harvest))
}

func (h *Handler) scopedHarvestQuery(c *gin.Context) *gorm.DB {
	return scopedHarvestQueryFor(h.DB, c)
}

func scopedHarvestQueryFor(db *gorm.DB, c *gin.Context) *gorm.DB {
	query := db.Model(&models.Harvest{}).Joins("JOIN fincas ON fincas.id = cosechas.finca_id")
	role, _ := c.Get(middleware.ContextRole)
	switch role {
	case models.RoleAdmin:
	case models.RoleProductor:
		query = query.Where("cosechas.productor_id = ?", userID(c))
	default:
		regionID := c.GetUint(middleware.ContextRegionID)
		if regionID == 0 {
			query = query.Where("1 = 0")
		} else {
			query = query.Where("fincas.region_id = ?", regionID)
		}
	}
	return query
}
