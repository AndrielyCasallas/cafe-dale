package handlers

import (
	"errors"
	"net/http"
	"strconv"

	"cafe-trazabilidad/internal/middleware"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type Handler struct {
	DB        *gorm.DB
	JWTSecret string
	UploadDir string
}

func respondError(c *gin.Context, status int, message string) {
	c.JSON(status, gin.H{"error": message})
}

func userID(c *gin.Context) uint {
	return middleware.UserID(c)
}

func pathID(c *gin.Context) (uint, bool) {
	value, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || value == 0 {
		respondError(c, http.StatusBadRequest, "id inválido")
		return 0, false
	}
	return uint(value), true
}

func databaseError(c *gin.Context, err error, operation string) {
	if errors.Is(err, gorm.ErrRecordNotFound) {
		respondError(c, http.StatusNotFound, "recurso no encontrado")
		return
	}
	respondError(c, http.StatusInternalServerError, operation)
}
