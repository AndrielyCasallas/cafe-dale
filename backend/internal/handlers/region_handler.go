package handlers

import (
	"net/http"
	"strings"

	"cafe-trazabilidad/internal/models"
	"github.com/gin-gonic/gin"
)

type regionRequest struct {
	Nombre       string `json:"nombre" binding:"required"`
	Departamento string `json:"departamento" binding:"required"`
}

// ListRegions godoc
// @Summary Listar regiones
// @Tags regiones
// @Produce json
// @Success 200 {array} models.Region
// @Failure 500 {object} map[string]string
// @Router /api/regiones [get]
func (h *Handler) ListRegions(c *gin.Context) {
	regions := make([]models.Region, 0)
	if err := h.DB.Order("nombre").Find(&regions).Error; err != nil {
		respondError(c, http.StatusInternalServerError, "no se pudieron consultar las regiones")
		return
	}
	c.JSON(http.StatusOK, regions)
}

// CreateRegion godoc
// @Summary Crear región
// @Tags regiones
// @Accept json
// @Produce json
// @Param region body regionRequest true "Datos de región"
// @Success 201 {object} models.Region
// @Failure 400 {object} map[string]string
// @Failure 409 {object} map[string]string
// @Security BearerAuth
// @Router /api/regiones [post]
func (h *Handler) CreateRegion(c *gin.Context) {
	var req regionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, "nombre y departamento son obligatorios")
		return
	}
	region := models.Region{Nombre: strings.TrimSpace(req.Nombre), Departamento: strings.TrimSpace(req.Departamento)}
	if region.Nombre == "" || region.Departamento == "" {
		respondError(c, http.StatusBadRequest, "nombre y departamento son obligatorios")
		return
	}
	if err := h.DB.Create(&region).Error; err != nil {
		if duplicateKey(err) {
			respondError(c, http.StatusConflict, "la región ya existe")
			return
		}
		respondError(c, http.StatusInternalServerError, "no se pudo crear la región")
		return
	}
	c.JSON(http.StatusCreated, region)
}
