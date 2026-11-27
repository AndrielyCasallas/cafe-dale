package handlers

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"cafe-trazabilidad/internal/models"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type priceRequest struct {
	NumeroFase       uint8   `json:"numero_fase" binding:"required,min=1,max=6"`
	VendedorID       uint    `json:"vendedor_id" binding:"required"`
	CompradorID      uint    `json:"comprador_id" binding:"required"`
	PesoNegociadoKG  float64 `json:"peso_negociado_kg" binding:"required,gt=0"`
	UnidadReferencia string  `json:"unidad_referencia"`
	PrecioPorKG      float64 `json:"precio_por_kg" binding:"required,gt=0"`
	Moneda           string  `json:"moneda"`
	Notas            *string `json:"notas_transaccion"`
}

var supplyChainRoles = []string{
	models.RoleProductor,
	models.RoleIntermediario,
	models.RoleCentroAcopio,
	models.RoleExportadora,
	models.RoleCompradorExterior,
}

// CreatePrice godoc
// @Summary Registrar compraventa y equivalencias de peso/precio
// @Tags precios
// @Accept json
// @Produce json
// @Param id path int true "ID de cosecha"
// @Param transaccion body priceRequest true "Datos de compraventa"
// @Success 201 {object} models.PriceResponse
// @Failure 400 {object} map[string]string
// @Failure 409 {object} map[string]string
// @Security BearerAuth
// @Router /api/cosechas/{id}/precios [post]
func (h *Handler) CreatePrice(c *gin.Context) {
	harvestID, ok := pathID(c)
	if !ok {
		return
	}
	var req priceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, "datos de transacción inválidos: "+err.Error())
		return
	}
	if req.VendedorID == req.CompradorID {
		respondError(c, http.StatusBadRequest, "vendedor y comprador deben ser distintos")
		return
	}
	if req.UnidadReferencia == "" {
		req.UnidadReferencia = "kg"
	}
	switch req.UnidadReferencia {
	case "kg", "bulto_62_5kg", "bulto_70kg", "carga_125kg":
	default:
		respondError(c, http.StatusBadRequest, "unidad_referencia inválida")
		return
	}
	if req.Moneda == "" {
		req.Moneda = "COP"
	}
	req.Moneda = strings.ToUpper(strings.TrimSpace(req.Moneda))
	if len(req.Moneda) != 3 {
		respondError(c, http.StatusBadRequest, "moneda debe ser un código ISO de tres caracteres")
		return
	}

	var created models.Price
	err := h.DB.Transaction(func(tx *gorm.DB) error {
		var harvest models.Harvest
		err := scopedHarvestQueryFor(tx, c).
			Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("cosechas.id = ?", harvestID).
			First(&harvest).Error
		if err != nil {
			return err
		}
		if req.PesoNegociadoKG > harvest.PesoActualKG {
			return errTradeWeight
		}
		if req.NumeroFase != harvest.FaseActual {
			return errTradePhase
		}
		var seller, buyer models.User
		if err := tx.First(&seller, req.VendedorID).Error; err != nil {
			return err
		}
		if err := tx.First(&buyer, req.CompradorID).Error; err != nil {
			return err
		}
		if !seller.Activo || !buyer.Activo {
			return errTradeRoles
		}
		sellerPosition := rolePosition(seller.Rol)
		buyerPosition := rolePosition(buyer.Rol)
		if sellerPosition < 0 || buyerPosition != sellerPosition+1 {
			return errTradeRoles
		}
		if userID(c) != seller.ID && userID(c) != buyer.ID {
			return errTradeActor
		}
		var latest models.Price
		err = tx.Where("cosecha_id = ?", harvestID).Order("fecha_transaccion DESC, id DESC").First(&latest).Error
		if err == nil {
			if latest.CompradorID != seller.ID {
				return errTradeSequence
			}
		} else if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		} else if seller.ID != harvest.ProductorID {
			return errTradeSequence
		}
		created = models.Price{
			CosechaID: harvestID, NumeroFase: req.NumeroFase,
			VendedorID: seller.ID, CompradorID: buyer.ID,
			PesoNegociadoKG: req.PesoNegociadoKG, UnidadReferencia: req.UnidadReferencia,
			PrecioPorKG: req.PrecioPorKG, ValorTotal: req.PesoNegociadoKG * req.PrecioPorKG,
			Moneda: req.Moneda, NotasTransaccion: req.Notas, FechaTransaccion: time.Now().UTC(),
		}
		if err := tx.Create(&created).Error; err != nil {
			return err
		}
		if buyer.Rol == models.RoleIntermediario {
			return tx.Model(&harvest).Update("intermediario_id", buyer.ID).Error
		}
		return nil
	})
	switch err {
	case nil:
		c.JSON(http.StatusCreated, models.ToPriceResponse(created))
	case errTradeWeight:
		respondError(c, http.StatusBadRequest, "el peso negociado no puede superar el peso actual de la cosecha")
	case errTradePhase:
		respondError(c, http.StatusConflict, "numero_fase debe coincidir con la fase actual de la cosecha")
	case errTradeRoles:
		respondError(c, http.StatusBadRequest, "la compraventa debe avanzar al siguiente rol de la cadena")
	case errTradeActor:
		respondError(c, http.StatusForbidden, "el usuario autenticado debe ser vendedor o comprador")
	case errTradeSequence:
		respondError(c, http.StatusConflict, "el vendedor no corresponde al último comprador de la cosecha")
	default:
		databaseError(c, err, "no se pudo registrar la transacción")
	}
}

func rolePosition(role string) int {
	for i, chainRole := range supplyChainRoles {
		if role == chainRole {
			return i
		}
	}
	return -1
}

var (
	errTradeWeight   = errors.New("trade weight exceeds harvest weight")
	errTradeRoles    = errors.New("invalid trade role transition")
	errTradeActor    = errors.New("actor is not a trade participant")
	errTradeSequence = errors.New("seller is not the previous buyer")
	errTradePhase    = errors.New("trade phase does not match harvest phase")
)
