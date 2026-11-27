CREATE DATABASE IF NOT EXISTS trazabilidad_cafe
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE trazabilidad_cafe;

CREATE TABLE regiones (
  id INT NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(100) NOT NULL,
  departamento VARCHAR(100) NOT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY nombre (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE usuarios (
  id INT NOT NULL AUTO_INCREMENT,
  region_id INT DEFAULT NULL,
  nombre_completo VARCHAR(150) NOT NULL,
  email VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  telefono VARCHAR(30) DEFAULT NULL,
  rol ENUM('productor','intermediario','centro_acopio','exportadora','comprador_exterior','admin') NOT NULL,
  activo TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY email (email),
  KEY fk_usuario_region (region_id),
  CONSTRAINT fk_usuario_region FOREIGN KEY (region_id) REFERENCES regiones (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE fincas (
  id INT NOT NULL AUTO_INCREMENT,
  productor_id INT NOT NULL,
  region_id INT NOT NULL,
  nombre_finca VARCHAR(150) NOT NULL,
  vereda VARCHAR(100) DEFAULT NULL,
  altitud_msnm INT NOT NULL,
  hectareas_cafe DECIMAL(6,2) DEFAULT NULL,
  certificaciones VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY fk_finca_productor (productor_id),
  KEY fk_finca_region (region_id),
  CONSTRAINT fk_finca_productor FOREIGN KEY (productor_id) REFERENCES usuarios (id) ON DELETE CASCADE,
  CONSTRAINT fk_finca_region FOREIGN KEY (region_id) REFERENCES regiones (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE cosechas (
  id INT NOT NULL AUTO_INCREMENT,
  codigo_cosecha VARCHAR(50) NOT NULL,
  finca_id INT NOT NULL,
  productor_id INT NOT NULL,
  intermediario_id INT DEFAULT NULL,
  variedad VARCHAR(80) NOT NULL,
  proceso VARCHAR(50) NOT NULL,
  peso_inicial_kg DECIMAL(10,2) NOT NULL,
  peso_actual_kg DECIMAL(10,2) NOT NULL,
  fase_actual TINYINT NOT NULL DEFAULT 1,
  nombre_fase_actual ENUM('1_aprovisionamiento','2_produccion','3_beneficio','4_acopio','5_trilla_industria','6_distribucion_exportacion') NOT NULL DEFAULT '1_aprovisionamiento',
  estado ENUM('en_proceso','disponible_venta','exportado','entregado') DEFAULT 'en_proceso',
  fecha_inicio DATE NOT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY codigo_cosecha (codigo_cosecha),
  KEY fk_cosecha_finca (finca_id),
  KEY fk_cosecha_productor (productor_id),
  KEY fk_cosecha_intermediario (intermediario_id),
  CONSTRAINT fk_cosecha_finca FOREIGN KEY (finca_id) REFERENCES fincas (id) ON DELETE CASCADE,
  CONSTRAINT fk_cosecha_intermediario FOREIGN KEY (intermediario_id) REFERENCES usuarios (id) ON DELETE SET NULL,
  CONSTRAINT fk_cosecha_productor FOREIGN KEY (productor_id) REFERENCES usuarios (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE cosecha_fases (
  id INT NOT NULL AUTO_INCREMENT,
  cosecha_id INT NOT NULL,
  numero_fase TINYINT NOT NULL,
  nombre_fase ENUM('1_aprovisionamiento','2_produccion','3_beneficio','4_acopio','5_trilla_industria','6_distribucion_exportacion') NOT NULL,
  responsable_id INT NOT NULL,
  fecha_inicio DATETIME NOT NULL,
  fecha_fin DATETIME DEFAULT NULL,
  peso_entrada_kg DECIMAL(10,2) DEFAULT NULL,
  peso_salida_kg DECIMAL(10,2) DEFAULT NULL,
  observaciones TEXT,
  datos_tecnicos JSON DEFAULT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_cosecha_fase (cosecha_id, numero_fase),
  KEY fk_fase_responsable (responsable_id),
  CONSTRAINT fk_fase_cosecha FOREIGN KEY (cosecha_id) REFERENCES cosechas (id) ON DELETE CASCADE,
  CONSTRAINT fk_fase_responsable FOREIGN KEY (responsable_id) REFERENCES usuarios (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE trazabilidad_precios (
  id INT NOT NULL AUTO_INCREMENT,
  cosecha_id INT NOT NULL,
  numero_fase TINYINT NOT NULL,
  vendedor_id INT NOT NULL,
  comprador_id INT NOT NULL,
  peso_negociado_kg DECIMAL(10,2) NOT NULL,
  unidad_referencia ENUM('kg','bulto_62_5kg','bulto_70kg','carga_125kg') DEFAULT 'kg',
  precio_por_kg DECIMAL(12,2) NOT NULL,
  valor_total DECIMAL(14,2) NOT NULL,
  moneda CHAR(3) NOT NULL DEFAULT 'COP',
  notas_transaccion VARCHAR(255) DEFAULT NULL,
  fecha_transaccion DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY fk_precio_cosecha (cosecha_id),
  KEY fk_precio_vendedor (vendedor_id),
  KEY fk_precio_comprador (comprador_id),
  CONSTRAINT fk_precio_cosecha FOREIGN KEY (cosecha_id) REFERENCES cosechas (id) ON DELETE CASCADE,
  CONSTRAINT fk_precio_vendedor FOREIGN KEY (vendedor_id) REFERENCES usuarios (id) ON DELETE RESTRICT,
  CONSTRAINT fk_precio_comprador FOREIGN KEY (comprador_id) REFERENCES usuarios (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE fase_evidencias (
  id INT NOT NULL AUTO_INCREMENT,
  cosecha_fase_id INT NOT NULL,
  autor_id INT NOT NULL,
  tipo_evidencia ENUM('foto','audio','texto') NOT NULL,
  titulo VARCHAR(150) DEFAULT NULL,
  contenido_texto TEXT,
  archivo_url VARCHAR(500) DEFAULT NULL,
  mime_type VARCHAR(80) DEFAULT NULL,
  duracion_segundos INT DEFAULT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY fk_evidencia_fase (cosecha_fase_id),
  KEY fk_evidencia_autor (autor_id),
  CONSTRAINT fk_evidencia_fase FOREIGN KEY (cosecha_fase_id) REFERENCES cosecha_fases (id) ON DELETE CASCADE,
  CONSTRAINT fk_evidencia_autor FOREIGN KEY (autor_id) REFERENCES usuarios (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO regiones (id, nombre, departamento) VALUES
  (1, 'Eje Cafetero', 'Caldas');

-- Credenciales de desarrollo: contraseña "password". Cámbielas antes de desplegar.
INSERT INTO usuarios (region_id, nombre_completo, email, password_hash, telefono, rol, activo) VALUES
  (1, 'Productor de Prueba', 'productor@example.com', '$2a$10$vZm4RsapwaprimR7TWLhJupxOk/6Xv3yEzVBjqTPh0AgJOERLmh8S', NULL, 'productor', 1),
  (1, 'Intermediario de Prueba', 'intermediario@example.com', '$2a$10$vZm4RsapwaprimR7TWLhJupxOk/6Xv3yEzVBjqTPh0AgJOERLmh8S', NULL, 'intermediario', 1),
  (1, 'Centro de Acopio de Prueba', 'acopio@example.com', '$2a$10$vZm4RsapwaprimR7TWLhJupxOk/6Xv3yEzVBjqTPh0AgJOERLmh8S', NULL, 'centro_acopio', 1),
  (1, 'Exportadora de Prueba', 'exportadora@example.com', '$2a$10$vZm4RsapwaprimR7TWLhJupxOk/6Xv3yEzVBjqTPh0AgJOERLmh8S', NULL, 'exportadora', 1),
  (1, 'Comprador Exterior de Prueba', 'comprador@example.com', '$2a$10$vZm4RsapwaprimR7TWLhJupxOk/6Xv3yEzVBjqTPh0AgJOERLmh8S', NULL, 'comprador_exterior', 1),
  (1, 'Administrador de Prueba', 'admin@example.com', '$2a$10$vZm4RsapwaprimR7TWLhJupxOk/6Xv3yEzVBjqTPh0AgJOERLmh8S', NULL, 'admin', 1);
