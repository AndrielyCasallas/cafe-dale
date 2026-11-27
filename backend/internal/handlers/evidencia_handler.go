package handlers

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"cafe-trazabilidad/internal/models"
	"github.com/gin-gonic/gin"
)

const maxEvidenceBytes = 15 << 20

type textEvidenceRequest struct {
	TipoEvidencia string  `json:"tipo_evidencia" binding:"required"`
	Titulo        *string `json:"titulo"`
	Contenido     string  `json:"contenido_texto" binding:"required"`
}

// CreateEvidence godoc
// @Summary Agregar evidencia de texto o archivo a una fase
// @Tags evidencias
// @Accept json,multipart/form-data
// @Produce json
// @Param id path int true "ID de cosecha"
// @Param faseId path int true "ID de fase"
// @Param file formData file false "Archivo de foto o audio"
// @Param tipo_evidencia formData string false "foto o audio"
// @Param titulo formData string false "Título de evidencia"
// @Param duracion_segundos formData int false "Duración del audio"
// @Param contenido_texto body textEvidenceRequest false "Nota de texto"
// @Success 201 {object} models.Evidence
// @Failure 400 {object} map[string]string
// @Security BearerAuth
// @Router /api/cosechas/{id}/fases/{faseId}/evidencias [post]
func (h *Handler) CreateEvidence(c *gin.Context) {
	harvestID, ok := pathID(c)
	if !ok {
		return
	}
	faseIDValue, err := parsePathUint(c.Param("faseId"))
	if err != nil {
		respondError(c, http.StatusBadRequest, "faseId inválido")
		return
	}
	var accessibleHarvest models.Harvest
	if err := scopedHarvestQueryFor(h.DB, c).
		Where("cosechas.id = ?", harvestID).First(&accessibleHarvest).Error; err != nil {
		databaseError(c, err, "no se pudo consultar la cosecha")
		return
	}
	var phase models.Phase
	err = h.DB.Where("id = ? AND cosecha_id = ?", faseIDValue, harvestID).
		First(&phase).Error
	if err != nil {
		databaseError(c, err, "no se pudo consultar la fase")
		return
	}
	if !canManagePhase(c, phase.NumeroFase) {
		respondError(c, http.StatusForbidden, "este rol no puede agregar evidencias a esta fase")
		return
	}

	var evidence models.Evidence
	if strings.HasPrefix(c.GetHeader("Content-Type"), "multipart/form-data") {
		evidence, err = h.saveUploadedEvidence(c, phase.ID)
	} else {
		var req textEvidenceRequest
		if bindErr := c.ShouldBindJSON(&req); bindErr != nil {
			respondError(c, http.StatusBadRequest, "nota de texto inválida: "+bindErr.Error())
			return
		}
		if req.TipoEvidencia != "texto" || strings.TrimSpace(req.Contenido) == "" {
			respondError(c, http.StatusBadRequest, "las solicitudes JSON deben contener una evidencia tipo texto")
			return
		}
		evidence = models.Evidence{
			CosechaFaseID: phase.ID, AutorID: userID(c), TipoEvidencia: "texto",
			Titulo: req.Titulo, ContenidoTexto: &req.Contenido,
		}
	}
	if err != nil {
		var statusErr *evidenceRequestError
		if errors.As(err, &statusErr) {
			respondError(c, statusErr.status, statusErr.message)
			return
		}
		respondError(c, http.StatusInternalServerError, "no se pudo guardar la evidencia")
		return
	}
	if err := h.DB.Create(&evidence).Error; err != nil {
		if evidence.ArchivoURL != nil {
			_ = os.Remove(filepath.Join(h.UploadDir, filepath.Base(*evidence.ArchivoURL)))
		}
		respondError(c, http.StatusInternalServerError, "no se pudo registrar la evidencia")
		return
	}
	c.JSON(http.StatusCreated, evidence)
}

func (h *Handler) saveUploadedEvidence(c *gin.Context, phaseID uint) (models.Evidence, error) {
	fileHeader, err := c.FormFile("file")
	if err != nil {
		return models.Evidence{}, &evidenceRequestError{http.StatusBadRequest, "se requiere el archivo en el campo file"}
	}
	if fileHeader.Size <= 0 || fileHeader.Size > maxEvidenceBytes {
		return models.Evidence{}, &evidenceRequestError{http.StatusRequestEntityTooLarge, "el archivo debe pesar entre 1 byte y 15 MB"}
	}
	file, err := fileHeader.Open()
	if err != nil {
		return models.Evidence{}, fmt.Errorf("open uploaded evidence: %w", err)
	}
	defer file.Close()
	sniff := make([]byte, 512)
	n, err := file.Read(sniff)
	if err != nil && err != io.EOF {
		return models.Evidence{}, fmt.Errorf("inspect uploaded evidence: %w", err)
	}
	mimeType := evidenceContentType(sniff[:n])
	kind := c.PostForm("tipo_evidencia")
	if (kind == "foto" && !strings.HasPrefix(mimeType, "image/")) ||
		(kind == "audio" && !strings.HasPrefix(mimeType, "audio/")) ||
		(kind != "foto" && kind != "audio") {
		return models.Evidence{}, &evidenceRequestError{http.StatusBadRequest, "el tipo debe ser foto o audio y coincidir con el contenido del archivo"}
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		return models.Evidence{}, fmt.Errorf("rewind uploaded evidence: %w", err)
	}
	if err := os.MkdirAll(h.UploadDir, 0750); err != nil {
		return models.Evidence{}, fmt.Errorf("create uploads directory: %w", err)
	}
	var random [16]byte
	if _, err := rand.Read(random[:]); err != nil {
		return models.Evidence{}, fmt.Errorf("generate evidence filename: %w", err)
	}
	extension := evidenceExtension(mimeType)
	filename := hex.EncodeToString(random[:]) + strings.ToLower(extension)
	target := filepath.Join(h.UploadDir, filename)
	output, err := os.OpenFile(target, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0640)
	if err != nil {
		return models.Evidence{}, fmt.Errorf("create evidence file: %w", err)
	}
	copied, copyErr := io.Copy(output, io.LimitReader(file, maxEvidenceBytes+1))
	if copyErr != nil {
		output.Close()
		_ = os.Remove(target)
		return models.Evidence{}, fmt.Errorf("store evidence file: %w", copyErr)
	}
	if copied > maxEvidenceBytes {
		output.Close()
		_ = os.Remove(target)
		return models.Evidence{}, &evidenceRequestError{http.StatusRequestEntityTooLarge, "el archivo supera el límite de 15 MB"}
	}
	if err = output.Close(); err != nil {
		_ = os.Remove(target)
		return models.Evidence{}, fmt.Errorf("close evidence file: %w", err)
	}
	title := c.PostForm("titulo")
	durationText := c.PostForm("duracion_segundos")
	var duration *int
	if durationText != "" {
		value, err := strconv.Atoi(durationText)
		if err != nil || value < 0 {
			_ = os.Remove(target)
			return models.Evidence{}, &evidenceRequestError{http.StatusBadRequest, "duracion_segundos debe ser un entero no negativo"}
		}
		duration = &value
	}
	url := "/uploads/" + filename
	mime := strings.Split(mimeType, ";")[0]
	return models.Evidence{
		CosechaFaseID: phaseID, AutorID: userID(c), TipoEvidencia: kind,
		Titulo: optionalString(title), ArchivoURL: &url, MimeType: &mime, DuracionSegundos: duration,
	}, nil
}

type evidenceRequestError struct {
	status  int
	message string
}

func (e *evidenceRequestError) Error() string { return e.message }

func optionalString(value string) *string {
	if strings.TrimSpace(value) == "" {
		return nil
	}
	value = strings.TrimSpace(value)
	return &value
}

func parsePathUint(value string) (uint, error) {
	id, err := strconv.ParseUint(value, 10, 64)
	if err != nil || id == 0 {
		return 0, fmt.Errorf("invalid id")
	}
	return uint(id), nil
}

func evidenceContentType(data []byte) string {
	detected := http.DetectContentType(data)
	if strings.HasPrefix(detected, "image/") || strings.HasPrefix(detected, "audio/") {
		return strings.Split(detected, ";")[0]
	}
	switch {
	case len(data) >= 12 && string(data[:4]) == "RIFF" && string(data[8:12]) == "WAVE":
		return "audio/wav"
	case len(data) >= 4 && string(data[:4]) == "OggS":
		return "audio/ogg"
	case len(data) >= 4 && string(data[:4]) == "fLaC":
		return "audio/flac"
	case len(data) >= 3 && string(data[:3]) == "ID3":
		return "audio/mpeg"
	case len(data) >= 2 && data[0] == 0xff && data[1]&0xe0 == 0xe0:
		return "audio/mpeg"
	case len(data) >= 8 && string(data[4:8]) == "ftyp":
		return "audio/mp4"
	default:
		return detected
	}
}

func evidenceExtension(contentType string) string {
	switch contentType {
	case "image/jpeg":
		return ".jpg"
	case "image/png":
		return ".png"
	case "image/gif":
		return ".gif"
	case "image/webp":
		return ".webp"
	case "audio/wav", "audio/x-wav":
		return ".wav"
	case "audio/ogg", "application/ogg":
		return ".ogg"
	case "audio/flac":
		return ".flac"
	case "audio/mp4":
		return ".m4a"
	case "audio/aac":
		return ".aac"
	case "audio/mpeg":
		return ".mp3"
	default:
		return ".bin"
	}
}
