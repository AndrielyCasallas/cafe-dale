package handlers

import (
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"cafe-trazabilidad/internal/models"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type phaseRequest struct {
	NumeroFase    uint8           `json:"numero_fase" binding:"required,min=1,max=6"`
	FechaInicio   *time.Time      `json:"fecha_inicio"`
	FechaFin      *time.Time      `json:"fecha_fin"`
	PesoEntradaKG *float64        `json:"peso_entrada_kg"`
	PesoSalidaKG  *float64        `json:"peso_salida_kg"`
	Observaciones *string         `json:"observaciones"`
	DatosTecnicos json.RawMessage `json:"datos_tecnicos" swaggertype:"object"`
}

// UpsertPhase godoc
// @Summary Registrar o actualizar una fase
// @Tags fases
// @Accept json
// @Produce json
// @Param id path int true "ID de cosecha"
// @Param fase body phaseRequest true "Datos de fase"
// @Success 200 {object} models.Phase
// @Failure 400 {object} map[string]string
// @Failure 404 {object} map[string]string
// @Security BearerAuth
// @Router /api/cosechas/{id}/fases [post]
func (h *Handler) UpsertPhase(c *gin.Context) {
	harvestID, ok := pathID(c)
	if !ok {
		return
	}
	var req phaseRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, "datos de fase inválidos: "+err.Error())
		return
	}
	if !canManagePhase(c, req.NumeroFase) {
		respondError(c, http.StatusForbidden, "este rol no puede gestionar la fase solicitada")
		return
	}
	if (req.PesoEntradaKG != nil && *req.PesoEntradaKG < 0) ||
		(req.PesoSalidaKG != nil && *req.PesoSalidaKG < 0) ||
		(len(req.DatosTecnicos) > 0 && !json.Valid(req.DatosTecnicos)) {
		respondError(c, http.StatusBadRequest, "pesos o datos_tecnicos inválidos")
		return
	}
	var phase models.Phase
	err := h.DB.Transaction(func(tx *gorm.DB) error {
		var harvest models.Harvest
		if err := scopedHarvestQueryFor(tx, c).
			Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("cosechas.id = ?", harvestID).First(&harvest).Error; err != nil {
			return err
		}
		if req.NumeroFase > harvest.FaseActual+1 {
			return errPhaseSequence
		}
		if req.NumeroFase == harvest.FaseActual+1 {
			var previous models.Phase
			if err := tx.Where("cosecha_id = ? AND numero_fase = ?", harvestID, harvest.FaseActual).First(&previous).Error; err != nil {
				return err
			}
			if previous.FechaFin == nil {
				finishedAt := time.Now().UTC()
				if err := tx.Model(&previous).Update("fecha_fin", finishedAt).Error; err != nil {
					return err
				}
			}
		}
		err := tx.Where("cosecha_id = ? AND numero_fase = ?", harvestID, req.NumeroFase).First(&phase).Error
		isNew := errors.Is(err, gorm.ErrRecordNotFound)
		if err != nil && !isNew {
			return err
		}
		start := time.Now().UTC()
		if req.FechaInicio != nil {
			start = req.FechaInicio.UTC()
		}
		if isNew {
			phase = models.Phase{
				CosechaID: harvestID, NumeroFase: req.NumeroFase,
				NombreFase: models.PhaseNames[req.NumeroFase-1], ResponsableID: userID(c),
				FechaInicio: start, FechaFin: req.FechaFin,
				PesoEntradaKG: req.PesoEntradaKG, PesoSalidaKG: req.PesoSalidaKG,
				Observaciones: req.Observaciones,
			}
			if len(req.DatosTecnicos) > 0 {
				phase.DatosTecnicos = models.JSON(append([]byte(nil), req.DatosTecnicos...))
			}
		}
		if isNew {
			if err := tx.Create(&phase).Error; err != nil {
				return err
			}
		} else {
			updates := make(map[string]any)
			if req.FechaInicio != nil {
				phase.FechaInicio = req.FechaInicio.UTC()
				updates["fecha_inicio"] = phase.FechaInicio
			}
			if req.FechaFin != nil {
				phase.FechaFin = req.FechaFin
				updates["fecha_fin"] = phase.FechaFin
			}
			if req.PesoEntradaKG != nil {
				phase.PesoEntradaKG = req.PesoEntradaKG
				updates["peso_entrada_kg"] = phase.PesoEntradaKG
			}
			if req.PesoSalidaKG != nil {
				phase.PesoSalidaKG = req.PesoSalidaKG
				updates["peso_salida_kg"] = phase.PesoSalidaKG
			}
			if req.Observaciones != nil {
				phase.Observaciones = req.Observaciones
				updates["observaciones"] = phase.Observaciones
			}
			if len(req.DatosTecnicos) > 0 {
				phase.DatosTecnicos = models.JSON(append([]byte(nil), req.DatosTecnicos...))
				updates["datos_tecnicos"] = phase.DatosTecnicos
			}
			if len(updates) > 0 {
				if err := tx.Model(&phase).Updates(updates).Error; err != nil {
					return err
				}
			}
		}
		updates := map[string]any{}
		if req.NumeroFase > harvest.FaseActual {
			updates["fase_actual"] = req.NumeroFase
			updates["nombre_fase_actual"] = models.PhaseNames[req.NumeroFase-1]
		}
		if req.PesoSalidaKG != nil && req.NumeroFase >= harvest.FaseActual {
			updates["peso_actual_kg"] = *req.PesoSalidaKG
		}
		if len(updates) > 0 {
			if err := tx.Model(&harvest).Updates(updates).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if errors.Is(err, errPhaseSequence) {
		respondError(c, http.StatusConflict, "no se pueden omitir fases; registre primero la fase siguiente disponible")
		return
	}
	if err != nil {
		databaseError(c, err, "no se pudo guardar la fase")
		return
	}
	c.JSON(http.StatusOK, phase)
}

var errPhaseSequence = errors.New("phase sequence violation")
