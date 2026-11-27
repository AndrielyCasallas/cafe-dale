package handlers

import (
	"errors"
	"net/http"
	"strings"

	"cafe-trazabilidad/internal/middleware"
	"cafe-trazabilidad/internal/models"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type farmRequest struct {
	ProductorID     uint     `json:"productor_id"`
	RegionID        uint     `json:"region_id" binding:"required"`
	NombreFinca     string   `json:"nombre_finca" binding:"required"`
	Vereda          *string  `json:"vereda"`
	AltitudMSNM     int      `json:"altitud_msnm" binding:"required"`
	HectareasCafe   *float64 `json:"hectareas_cafe"`
	Certificaciones *string  `json:"certificaciones"`
}

// ListFarms godoc
// @Summary Listar fincas
// @Tags fincas
// @Produce json
// @Success 200 {array} models.Farm
// @Failure 500 {object} map[string]string
// @Security BearerAuth
// @Router /api/fincas [get]
func (h *Handler) ListFarms(c *gin.Context) {
	query := h.DB.Preload("Productor").Preload("Region")
	role, _ := c.Get(middleware.ContextRole)
	switch role {
	case models.RoleAdmin:
	case models.RoleProductor:
		query = query.Where("productor_id = ?", userID(c))
	default:
		regionID := c.GetUint(middleware.ContextRegionID)
		if regionID == 0 {
			query = query.Where("1 = 0")
		} else {
			query = query.Where("region_id = ?", regionID)
		}
	}
	farms := make([]models.Farm, 0)
	if err := query.Order("fincas.id DESC").Find(&farms).Error; err != nil {
		respondError(c, http.StatusInternalServerError, "no se pudieron consultar las fincas")
		return
	}
	c.JSON(http.StatusOK, farms)
}

// CreateFarm godoc
// @Summary Crear finca
// @Tags fincas
// @Accept json
// @Produce json
// @Param finca body farmRequest true "Datos de finca"
// @Success 201 {object} models.Farm
// @Failure 400 {object} map[string]string
// @Security BearerAuth
// @Router /api/fincas [post]
func (h *Handler) CreateFarm(c *gin.Context) {
	var req farmRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, "datos de finca inválidos: "+err.Error())
		return
	}
	if req.AltitudMSNM <= 0 || req.NombreFinca == "" || (req.HectareasCafe != nil && *req.HectareasCafe < 0) {
		respondError(c, http.StatusBadRequest, "nombre, altitud positiva y hectáreas no negativas son requeridos")
		return
	}
	var user models.User
	if err := h.DB.First(&user, userID(c)).Error; err != nil {
		databaseError(c, err, "no se pudo consultar el usuario")
		return
	}
	if user.Rol != models.RoleAdmin {
		req.ProductorID = user.ID
		if user.Rol != models.RoleProductor {
			respondError(c, http.StatusForbidden, "solo un productor o administrador puede crear fincas")
			return
		}
		if user.RegionID == nil || *user.RegionID != req.RegionID {
			respondError(c, http.StatusForbidden, "la finca debe pertenecer a la región del productor")
			return
		}
	} else if req.ProductorID == 0 {
		respondError(c, http.StatusBadRequest, "productor_id es obligatorio para el administrador")
		return
	}
	var producer models.User
	if err := h.DB.Where("id = ? AND rol = ?", req.ProductorID, models.RoleProductor).First(&producer).Error; err != nil {
		databaseError(c, err, "productor inválido")
		return
	}
	farm := models.Farm{
		ProductorID: req.ProductorID, RegionID: req.RegionID, NombreFinca: strings.TrimSpace(req.NombreFinca),
		Vereda: req.Vereda, AltitudMSNM: req.AltitudMSNM, HectareasCafe: req.HectareasCafe,
		Certificaciones: req.Certificaciones,
	}
	if err := h.DB.Create(&farm).Error; err != nil {
		if errors.Is(err, gorm.ErrForeignKeyViolated) {
			respondError(c, http.StatusBadRequest, "productor o región inexistente")
			return
		}
		respondError(c, http.StatusInternalServerError, "no se pudo crear la finca")
		return
	}
	if err := h.DB.Preload("Productor").Preload("Region").First(&farm, farm.ID).Error; err != nil {
		respondError(c, http.StatusInternalServerError, "finca creada, pero no se pudo cargar su detalle")
		return
	}
	c.JSON(http.StatusCreated, farm)
}
