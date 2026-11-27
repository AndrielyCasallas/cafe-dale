package handlers

import (
	"errors"
	"net/http"
	"strings"

	"cafe-trazabilidad/internal/middleware"
	"cafe-trazabilidad/internal/models"
	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type registerRequest struct {
	RegionID       *uint   `json:"region_id"`
	NombreCompleto string  `json:"nombre_completo" binding:"required"`
	Email          string  `json:"email" binding:"required,email"`
	Password       string  `json:"password" binding:"required,min=8"`
	Telefono       *string `json:"telefono"`
	Rol            string  `json:"rol" binding:"required"`
}

type loginRequest struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
}

// Register godoc
// @Summary Registrar usuario
// @Tags autenticacion
// @Accept json
// @Produce json
// @Param usuario body registerRequest true "Datos de registro"
// @Success 201 {object} models.User
// @Failure 400 {object} map[string]string
// @Failure 409 {object} map[string]string
// @Router /api/auth/register [post]
func (h *Handler) Register(c *gin.Context) {
	var req registerRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, "datos de registro inválidos: "+err.Error())
		return
	}
	req.Email = strings.ToLower(strings.TrimSpace(req.Email))
	req.NombreCompleto = strings.TrimSpace(req.NombreCompleto)
	req.Rol = strings.ToLower(strings.TrimSpace(req.Rol))
	if req.NombreCompleto == "" || !validRole(req.Rol) || req.Rol == models.RoleAdmin {
		respondError(c, http.StatusBadRequest, "nombre o rol inválido; admin no puede registrarse públicamente")
		return
	}
	if req.Rol == models.RoleProductor && req.RegionID == nil {
		respondError(c, http.StatusBadRequest, "region_id es obligatorio para el productor")
		return
	}
	if req.RegionID != nil {
		var region models.Region
		if err := h.DB.First(&region, *req.RegionID).Error; err != nil {
			databaseError(c, err, "region_id inválido")
			return
		}
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		respondError(c, http.StatusInternalServerError, "no se pudo proteger la contraseña")
		return
	}
	user := models.User{
		RegionID: req.RegionID, NombreCompleto: req.NombreCompleto, Email: req.Email,
		PasswordHash: string(hash), Telefono: req.Telefono, Rol: req.Rol, Activo: true,
	}
	if err := h.DB.Create(&user).Error; err != nil {
		if duplicateKey(err) {
			respondError(c, http.StatusConflict, "el correo ya está registrado")
			return
		}
		respondError(c, http.StatusInternalServerError, "no se pudo registrar el usuario")
		return
	}
	c.JSON(http.StatusCreated, user)
}

// Login godoc
// @Summary Iniciar sesión
// @Tags autenticacion
// @Accept json
// @Produce json
// @Param credenciales body loginRequest true "Credenciales"
// @Success 200 {object} map[string]interface{}
// @Failure 401 {object} map[string]string
// @Router /api/auth/login [post]
func (h *Handler) Login(c *gin.Context) {
	var req loginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, "credenciales inválidas")
		return
	}
	var user models.User
	err := h.DB.Where("email = ?", strings.ToLower(strings.TrimSpace(req.Email))).First(&user).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		respondError(c, http.StatusUnauthorized, "correo o contraseña incorrectos")
		return
	}
	if err != nil {
		respondError(c, http.StatusInternalServerError, "no se pudo validar el inicio de sesión")
		return
	}
	if !user.Activo || bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)) != nil {
		respondError(c, http.StatusUnauthorized, "correo o contraseña incorrectos")
		return
	}
	token, err := middleware.CreateToken(h.JWTSecret, user)
	if err != nil {
		respondError(c, http.StatusInternalServerError, "no se pudo crear el token")
		return
	}
	c.JSON(http.StatusOK, gin.H{"token": token, "token_type": "Bearer", "expires_in": 86400, "user": user})
}

// Me godoc
// @Summary Obtener perfil autenticado
// @Tags autenticacion
// @Produce json
// @Success 200 {object} models.User
// @Failure 401 {object} map[string]string
// @Security BearerAuth
// @Router /api/auth/me [get]
func (h *Handler) Me(c *gin.Context) {
	var user models.User
	if err := h.DB.First(&user, userID(c)).Error; err != nil {
		databaseError(c, err, "no se pudo consultar el usuario")
		return
	}
	if !user.Activo {
		respondError(c, http.StatusForbidden, "usuario inactivo")
		return
	}
	c.JSON(http.StatusOK, user)
}

func validRole(role string) bool {
	switch role {
	case models.RoleProductor, models.RoleIntermediario, models.RoleCentroAcopio, models.RoleExportadora, models.RoleCompradorExterior, models.RoleAdmin:
		return true
	default:
		return false
	}
}

func duplicateKey(err error) bool {
	return err != nil && (errors.Is(err, gorm.ErrDuplicatedKey) || strings.Contains(strings.ToLower(err.Error()), "duplicate"))
}
