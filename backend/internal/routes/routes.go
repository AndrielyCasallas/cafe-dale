package routes

import (
	"net/http"

	"cafe-trazabilidad/internal/handlers"
	"cafe-trazabilidad/internal/middleware"
	"cafe-trazabilidad/internal/models"
	"github.com/gin-gonic/gin"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"
)

func Register(router *gin.Engine, h *handlers.Handler) {
	router.GET("/", func(c *gin.Context) {
		c.Redirect(http.StatusTemporaryRedirect, "/swagger/index.html")
	})
	router.GET("/health", h.Health)
	router.Static("/uploads", h.UploadDir)
	router.GET("/swagger", func(c *gin.Context) {
		c.Redirect(http.StatusTemporaryRedirect, "/swagger/index.html")
	})
	router.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))

	api := router.Group("/api")
	api.POST("/auth/register", h.Register)
	api.POST("/auth/login", h.Login)
	api.GET("/regiones", h.ListRegions)

	protected := api.Group("")
	protected.Use(middleware.Auth(h.JWTSecret))
	protected.GET("/auth/me", h.Me)

	protected.POST("/regiones", middleware.RequireRoles(models.RoleAdmin), h.CreateRegion)
	protected.GET("/usuarios", h.ListTradeParticipants)
	protected.GET("/fincas", h.ListFarms)
	protected.POST("/fincas", middleware.RequireRoles(models.RoleProductor, models.RoleAdmin), h.CreateFarm)
	protected.GET("/cosechas", h.ListHarvests)
	protected.GET("/cosechas/:id", h.GetHarvest)
	protected.POST("/cosechas", middleware.RequireRoles(models.RoleProductor, models.RoleAdmin), h.CreateHarvest)
	protected.POST("/cosechas/:id/fases", h.UpsertPhase)
	protected.POST("/cosechas/:id/fases/:faseId/evidencias", h.CreateEvidence)
	protected.POST("/cosechas/:id/precios", h.CreatePrice)
}
