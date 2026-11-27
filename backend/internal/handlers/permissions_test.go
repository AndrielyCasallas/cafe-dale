package handlers

import (
	"net/http/httptest"
	"testing"

	"cafe-trazabilidad/internal/middleware"
	"cafe-trazabilidad/internal/models"
	"github.com/gin-gonic/gin"
)

func TestRoleForPhase(t *testing.T) {
	tests := []struct {
		phase uint8
		role  string
	}{
		{phase: 1, role: models.RoleProductor},
		{phase: 2, role: models.RoleIntermediario},
		{phase: 3, role: models.RoleCentroAcopio},
		{phase: 4, role: models.RoleExportadora},
		{phase: 5, role: models.RoleCompradorExterior},
		{phase: 6, role: models.RoleCompradorExterior},
	}
	for _, test := range tests {
		if got := roleForPhase(test.phase); got != test.role {
			t.Errorf("roleForPhase(%d) = %q, want %q", test.phase, got, test.role)
		}
	}
}

func TestCanManagePhase(t *testing.T) {
	gin.SetMode(gin.TestMode)
	tests := []struct {
		name  string
		role  string
		phase uint8
		want  bool
	}{
		{name: "assigned role", role: models.RoleIntermediario, phase: 2, want: true},
		{name: "other role", role: models.RoleProductor, phase: 2, want: false},
		{name: "administrator", role: models.RoleAdmin, phase: 6, want: true},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			ctx, _ := gin.CreateTestContext(httptest.NewRecorder())
			ctx.Set(middleware.ContextRole, test.role)
			if got := canManagePhase(ctx, test.phase); got != test.want {
				t.Errorf("canManagePhase(%q, %d) = %t, want %t", test.role, test.phase, got, test.want)
			}
		})
	}
}
