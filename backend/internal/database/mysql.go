package database

import (
	"fmt"
	"net"
	"time"

	"cafe-trazabilidad/internal/config"
	mysqlDriver "github.com/go-sql-driver/mysql"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
)

func Open(cfg config.Config) (*gorm.DB, error) {
	dsnConfig := mysqlDriver.Config{
		User: cfg.DBUser, Passwd: cfg.DBPassword, Net: "tcp",
		Addr: net.JoinHostPort(cfg.DBHost, cfg.DBPort), DBName: cfg.DBName,
		ParseTime: true, Loc: time.UTC, Params: map[string]string{"charset": "utf8mb4"},
	}
	dsn := dsnConfig.FormatDSN()
	db, err := gorm.Open(mysql.New(mysql.Config{
		DSN:                       dsn,
		SkipInitializeWithVersion: true,
	}), &gorm.Config{DisableAutomaticPing: true})
	if err != nil {
		return nil, fmt.Errorf("open MySQL connection: %w", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("get MySQL connection pool: %w", err)
	}
	sqlDB.SetMaxOpenConns(25)
	sqlDB.SetMaxIdleConns(5)
	sqlDB.SetConnMaxLifetime(5 * time.Minute)
	return db, nil
}
