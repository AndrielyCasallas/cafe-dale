package database

import (
	"testing"

	"cafe-trazabilidad/internal/config"
)

func TestOpenDoesNotRequireDatabaseToBeAvailable(t *testing.T) {
	db, err := Open(config.Config{
		DBHost: "127.0.0.1", DBPort: "1", DBUser: "test",
		DBPassword: "test", DBName: "test",
	})
	if err != nil {
		t.Fatalf("Open should create a lazy connection pool without requiring MySQL: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	if err := sqlDB.Close(); err != nil {
		t.Fatal(err)
	}
}
