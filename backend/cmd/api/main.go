// @title Trazabilidad Cafetera API
// @version 1.0
// @description API REST de trazabilidad y comercialización de café.
// @host localhost:8080
// @BasePath /
// @securityDefinitions.apikey BearerAuth
// @in header
// @name Authorization
package main

import (
	"log"
	"net/http"
	"os"
	"time"

	_ "cafe-trazabilidad/docs"
	"cafe-trazabilidad/internal/config"
	"cafe-trazabilidad/internal/database"
	"cafe-trazabilidad/internal/handlers"
	"cafe-trazabilidad/internal/middleware"
	"cafe-trazabilidad/internal/routes"
	"github.com/gin-gonic/gin"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("configuration error: %v", err)
	}
	db, err := database.Open(cfg)
	if err != nil {
		log.Fatalf("database error: %v", err)
	}
	if err := os.MkdirAll("./uploads", 0750); err != nil {
		log.Fatalf("create uploads directory: %v", err)
	}

	if os.Getenv("GIN_MODE") == "" {
		gin.SetMode(gin.ReleaseMode)
	}
	router := gin.New()
	router.MaxMultipartMemory = 16 << 20
	router.Use(gin.Logger(), gin.Recovery(), middleware.CORS())
	routes.Register(router, &handlers.Handler{DB: db, JWTSecret: cfg.JWTSecret, UploadDir: "./uploads"})

	server := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           router,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
		MaxHeaderBytes:    1 << 20,
	}
	log.Printf("API listening on :%s", cfg.Port)
	if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatalf("HTTP server error: %v", err)
	}
}
