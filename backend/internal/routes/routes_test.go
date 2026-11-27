package routes

import (
	"net/http"
	"net/http/httptest"
	"testing"

	_ "cafe-trazabilidad/docs"
	"cafe-trazabilidad/internal/handlers"
	"github.com/gin-gonic/gin"
)

func TestSwaggerIsAvailableWithoutDatabaseRequests(t *testing.T) {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	Register(router, &handlers.Handler{UploadDir: t.TempDir()})

	for _, path := range []string{"/swagger/index.html", "/swagger/doc.json"} {
		response := httptest.NewRecorder()
		router.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
		if response.Code != http.StatusOK {
			t.Errorf("GET %s returned %d, want %d", path, response.Code, http.StatusOK)
		}
	}

	response := httptest.NewRecorder()
	router.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/", nil))
	if response.Code != http.StatusTemporaryRedirect {
		t.Fatalf("GET / returned %d, want %d", response.Code, http.StatusTemporaryRedirect)
	}
	if got := response.Header().Get("Location"); got != "/swagger/index.html" {
		t.Fatalf("GET / redirected to %q, want /swagger/index.html", got)
	}
}

func TestTradeParticipantsRequiresAuthentication(t *testing.T) {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	Register(router, &handlers.Handler{UploadDir: t.TempDir(), JWTSecret: "test-secret-with-more-than-thirty-two-bytes"})

	response := httptest.NewRecorder()
	router.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/usuarios", nil))
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("GET /api/usuarios returned %d, want %d", response.Code, http.StatusUnauthorized)
	}
}
