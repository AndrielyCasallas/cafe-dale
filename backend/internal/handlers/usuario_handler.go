package handlers

import (
	"net/http"

	"cafe-trazabilidad/internal/models"
	"github.com/gin-gonic/gin"
)

type tradeParticipant struct {
	ID             uint   `json:"id"`
	NombreCompleto string `json:"nombre_completo"`
	Rol            string `json:"rol"`
}

// ListTradeParticipants godoc
// @Summary Listar participantes disponibles para compraventas
// @Tags usuarios
// @Produce json
// @Success 200 {array} tradeParticipant
// @Security BearerAuth
// @Router /api/usuarios [get]
func (h *Handler) ListTradeParticipants(c *gin.Context) {
	participants := make([]tradeParticipant, 0)
	if err := h.DB.Model(&models.User{}).
		Select("id, nombre_completo, rol").
		Where("activo = ? AND rol IN ?", true, []string{
			models.RoleProductor,
			models.RoleIntermediario,
			models.RoleCentroAcopio,
			models.RoleExportadora,
			models.RoleCompradorExterior,
		}).
		Order("rol ASC").
		Order("nombre_completo ASC").
		Scan(&participants).Error; err != nil {
		respondError(c, http.StatusInternalServerError, "no se pudieron consultar los participantes")
		return
	}
	c.JSON(http.StatusOK, participants)
}
