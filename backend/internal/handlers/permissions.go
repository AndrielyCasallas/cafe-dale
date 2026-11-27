package handlers

import (
	"cafe-trazabilidad/internal/middleware"
	"cafe-trazabilidad/internal/models"
	"github.com/gin-gonic/gin"
)

func roleForPhase(phase uint8) string {
	switch phase {
	case 1:
		return models.RoleProductor
	case 2:
		return models.RoleIntermediario
	case 3:
		return models.RoleCentroAcopio
	case 4:
		return models.RoleExportadora
	default:
		return models.RoleCompradorExterior
	}
}

func canManagePhase(c *gin.Context, phase uint8) bool {
	role, _ := c.Get(middleware.ContextRole)
	return role == models.RoleAdmin || role == roleForPhase(phase)
}
