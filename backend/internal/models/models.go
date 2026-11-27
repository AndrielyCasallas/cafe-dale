package models

import (
	"time"
)

const (
	RoleProductor         = "productor"
	RoleIntermediario     = "intermediario"
	RoleCentroAcopio      = "centro_acopio"
	RoleExportadora       = "exportadora"
	RoleCompradorExterior = "comprador_exterior"
	RoleAdmin             = "admin"
	StatusEnProceso       = "en_proceso"
	StatusDisponibleVenta = "disponible_venta"
	StatusExportado       = "exportado"
	StatusEntregado       = "entregado"
)

var PhaseNames = []string{
	"1_aprovisionamiento",
	"2_produccion",
	"3_beneficio",
	"4_acopio",
	"5_trilla_industria",
	"6_distribucion_exportacion",
}

type Region struct {
	ID           uint      `json:"id" gorm:"primaryKey"`
	Nombre       string    `json:"nombre" gorm:"size:100;not null;uniqueIndex"`
	Departamento string    `json:"departamento" gorm:"size:100;not null"`
	CreatedAt    time.Time `json:"created_at"`
}

func (Region) TableName() string { return "regiones" }

type User struct {
	ID             uint      `json:"id" gorm:"primaryKey"`
	RegionID       *uint     `json:"region_id"`
	NombreCompleto string    `json:"nombre_completo" gorm:"size:150;not null"`
	Email          string    `json:"email" gorm:"size:150;not null;uniqueIndex"`
	PasswordHash   string    `json:"-" gorm:"size:255;not null"`
	Telefono       *string   `json:"telefono,omitempty" gorm:"size:30"`
	Rol            string    `json:"rol" gorm:"size:32;not null"`
	Activo         bool      `json:"activo" gorm:"default:true"`
	CreatedAt      time.Time `json:"created_at"`
}

func (User) TableName() string { return "usuarios" }

type Farm struct {
	ID              uint      `json:"id" gorm:"primaryKey"`
	ProductorID     uint      `json:"productor_id"`
	RegionID        uint      `json:"region_id"`
	NombreFinca     string    `json:"nombre_finca"`
	Vereda          *string   `json:"vereda,omitempty"`
	AltitudMSNM     int       `json:"altitud_msnm"`
	HectareasCafe   *float64  `json:"hectareas_cafe,omitempty"`
	Certificaciones *string   `json:"certificaciones,omitempty"`
	CreatedAt       time.Time `json:"created_at"`
	Productor       User      `json:"productor,omitempty" gorm:"foreignKey:ProductorID"`
	Region          Region    `json:"region,omitempty" gorm:"foreignKey:RegionID"`
}

func (Farm) TableName() string { return "fincas" }

type Harvest struct {
	ID               uint      `json:"id" gorm:"primaryKey"`
	CodigoCosecha    string    `json:"codigo_cosecha" gorm:"size:50;not null;uniqueIndex"`
	FincaID          uint      `json:"finca_id"`
	ProductorID      uint      `json:"productor_id"`
	IntermediarioID  *uint     `json:"intermediario_id,omitempty"`
	Variedad         string    `json:"variedad" gorm:"size:80;not null"`
	Proceso          string    `json:"proceso" gorm:"size:50;not null"`
	PesoInicialKG    float64   `json:"peso_inicial_kg"`
	PesoActualKG     float64   `json:"peso_actual_kg"`
	FaseActual       uint8     `json:"fase_actual"`
	NombreFaseActual string    `json:"nombre_fase_actual"`
	Estado           string    `json:"estado"`
	FechaInicio      time.Time `json:"fecha_inicio" gorm:"type:date"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
	Finca            Farm      `json:"finca,omitempty" gorm:"foreignKey:FincaID"`
	Productor        User      `json:"productor,omitempty" gorm:"foreignKey:ProductorID"`
	Intermediario    *User     `json:"intermediario,omitempty" gorm:"foreignKey:IntermediarioID"`
	Fases            []Phase   `json:"fases,omitempty" gorm:"foreignKey:CosechaID"`
	Precios          []Price   `json:"trazabilidad_precios,omitempty" gorm:"foreignKey:CosechaID"`
}

func (Harvest) TableName() string { return "cosechas" }

type Phase struct {
	ID            uint       `json:"id" gorm:"primaryKey"`
	CosechaID     uint       `json:"cosecha_id"`
	NumeroFase    uint8      `json:"numero_fase"`
	NombreFase    string     `json:"nombre_fase"`
	ResponsableID uint       `json:"responsable_id"`
	FechaInicio   time.Time  `json:"fecha_inicio"`
	FechaFin      *time.Time `json:"fecha_fin,omitempty"`
	PesoEntradaKG *float64   `json:"peso_entrada_kg,omitempty"`
	PesoSalidaKG  *float64   `json:"peso_salida_kg,omitempty"`
	Observaciones *string    `json:"observaciones,omitempty"`
	DatosTecnicos JSON       `json:"datos_tecnicos,omitempty" gorm:"type:json" swaggertype:"object"`
	CreatedAt     time.Time  `json:"created_at"`
	Evidencias    []Evidence `json:"evidencias,omitempty" gorm:"foreignKey:CosechaFaseID"`
}

func (Phase) TableName() string { return "cosecha_fases" }

type Price struct {
	ID               uint      `json:"id" gorm:"primaryKey"`
	CosechaID        uint      `json:"cosecha_id"`
	NumeroFase       uint8     `json:"numero_fase"`
	VendedorID       uint      `json:"vendedor_id"`
	CompradorID      uint      `json:"comprador_id"`
	PesoNegociadoKG  float64   `json:"peso_negociado_kg"`
	UnidadReferencia string    `json:"unidad_referencia"`
	PrecioPorKG      float64   `json:"precio_por_kg"`
	ValorTotal       float64   `json:"valor_total"`
	Moneda           string    `json:"moneda"`
	NotasTransaccion *string   `json:"notas_transaccion,omitempty"`
	FechaTransaccion time.Time `json:"fecha_transaccion"`
}

func (Price) TableName() string { return "trazabilidad_precios" }

type Evidence struct {
	ID               uint      `json:"id" gorm:"primaryKey"`
	CosechaFaseID    uint      `json:"cosecha_fase_id"`
	AutorID          uint      `json:"autor_id"`
	TipoEvidencia    string    `json:"tipo_evidencia"`
	Titulo           *string   `json:"titulo,omitempty"`
	ContenidoTexto   *string   `json:"contenido_texto,omitempty"`
	ArchivoURL       *string   `json:"archivo_url,omitempty"`
	MimeType         *string   `json:"mime_type,omitempty"`
	DuracionSegundos *int      `json:"duracion_segundos,omitempty"`
	CreatedAt        time.Time `json:"created_at"`
}

func (Evidence) TableName() string { return "fase_evidencias" }

type WeightEquivalences struct {
	Bultos625 float64 `json:"bultos_62_5kg"`
	Bultos70  float64 `json:"bultos_70kg"`
	Cargas125 float64 `json:"cargas_125kg"`
}

type HarvestResponse struct {
	Harvest
	EquivalenciasPeso WeightEquivalences `json:"equivalencias_peso"`
}

type PriceResponse struct {
	Price
	EquivalenciasPeso  WeightEquivalences `json:"equivalencias_peso"`
	EquivalenciasValor struct {
		PorBulto625 float64 `json:"valor_por_bulto_62_5kg"`
		PorBulto70  float64 `json:"valor_por_bulto_70kg"`
		PorCarga125 float64 `json:"valor_por_carga_125kg"`
	} `json:"equivalencias_precio"`
}

func Equivalences(weightKG float64) WeightEquivalences {
	return WeightEquivalences{
		Bultos625: weightKG / 62.5,
		Bultos70:  weightKG / 70,
		Cargas125: weightKG / 125,
	}
}

func ToHarvestResponse(h Harvest) HarvestResponse {
	return HarvestResponse{Harvest: h, EquivalenciasPeso: Equivalences(h.PesoActualKG)}
}

func ToPriceResponse(p Price) PriceResponse {
	response := PriceResponse{Price: p, EquivalenciasPeso: Equivalences(p.PesoNegociadoKG)}
	response.EquivalenciasValor.PorBulto625 = p.PrecioPorKG * 62.5
	response.EquivalenciasValor.PorBulto70 = p.PrecioPorKG * 70
	response.EquivalenciasValor.PorCarga125 = p.PrecioPorKG * 125
	return response
}
