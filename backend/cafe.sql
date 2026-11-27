-- phpMyAdmin SQL Dump
-- version 5.2.3
-- https://www.phpmyadmin.net/
--
-- Host: db
-- Generation Time: Nov 27, 2026 at 07:25 PM
-- Server version: 26.10.0
-- PHP Version: 8.3.36

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `cafe`
--

-- --------------------------------------------------------

--
-- Table structure for table `cosechas`
--

CREATE TABLE `cosechas` (
  `id` int NOT NULL,
  `codigo_cosecha` varchar(50) NOT NULL,
  `finca_id` int NOT NULL,
  `productor_id` int NOT NULL,
  `intermediario_id` int DEFAULT NULL,
  `variedad` varchar(80) NOT NULL,
  `proceso` varchar(50) NOT NULL,
  `peso_inicial_kg` decimal(10,2) NOT NULL,
  `peso_actual_kg` decimal(10,2) NOT NULL,
  `fase_actual` tinyint NOT NULL DEFAULT '1',
  `nombre_fase_actual` enum('1_aprovisionamiento','2_produccion','3_beneficio','4_acopio','5_trilla_industria','6_distribucion_exportacion') NOT NULL DEFAULT '1_aprovisionamiento',
  `estado` enum('en_proceso','disponible_venta','exportado','entregado') DEFAULT 'en_proceso',
  `fecha_inicio` date NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `cosecha_fases`
--

CREATE TABLE `cosecha_fases` (
  `id` int NOT NULL,
  `cosecha_id` int NOT NULL,
  `numero_fase` tinyint NOT NULL,
  `nombre_fase` enum('1_aprovisionamiento','2_produccion','3_beneficio','4_acopio','5_trilla_industria','6_distribucion_exportacion') NOT NULL,
  `responsable_id` int NOT NULL,
  `fecha_inicio` datetime NOT NULL,
  `fecha_fin` datetime DEFAULT NULL,
  `peso_entrada_kg` decimal(10,2) DEFAULT NULL,
  `peso_salida_kg` decimal(10,2) DEFAULT NULL,
  `observaciones` text,
  `datos_tecnicos` json DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `fase_evidencias`
--

CREATE TABLE `fase_evidencias` (
  `id` int NOT NULL,
  `cosecha_fase_id` int NOT NULL,
  `autor_id` int NOT NULL,
  `tipo_evidencia` enum('foto','audio','texto') NOT NULL,
  `titulo` varchar(150) DEFAULT NULL,
  `contenido_texto` text,
  `archivo_url` varchar(500) DEFAULT NULL,
  `mime_type` varchar(80) DEFAULT NULL,
  `duracion_segundos` int DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `fincas`
--

CREATE TABLE `fincas` (
  `id` int NOT NULL,
  `productor_id` int NOT NULL,
  `region_id` int NOT NULL,
  `nombre_finca` varchar(150) NOT NULL,
  `vereda` varchar(100) DEFAULT NULL,
  `altitud_msnm` int NOT NULL,
  `hectareas_cafe` decimal(6,2) DEFAULT NULL,
  `certificaciones` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `regiones`
--

CREATE TABLE `regiones` (
  `id` int NOT NULL,
  `nombre` varchar(100) NOT NULL,
  `departamento` varchar(100) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `trazabilidad_precios`
--

CREATE TABLE `trazabilidad_precios` (
  `id` int NOT NULL,
  `cosecha_id` int NOT NULL,
  `numero_fase` tinyint NOT NULL,
  `vendedor_id` int NOT NULL,
  `comprador_id` int NOT NULL,
  `peso_negociado_kg` decimal(10,2) NOT NULL,
  `unidad_referencia` enum('kg','bulto_62_5kg','bulto_70kg','carga_125kg') DEFAULT 'kg',
  `precio_por_kg` decimal(12,2) NOT NULL,
  `valor_total` decimal(14,2) NOT NULL,
  `moneda` char(3) NOT NULL DEFAULT 'COP',
  `notas_transaccion` varchar(255) DEFAULT NULL,
  `fecha_transaccion` datetime DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `usuarios`
--

CREATE TABLE `usuarios` (
  `id` int NOT NULL,
  `region_id` int DEFAULT NULL,
  `nombre_completo` varchar(150) NOT NULL,
  `email` varchar(150) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `telefono` varchar(30) DEFAULT NULL,
  `rol` enum('productor','intermediario','centro_acopio','exportadora','comprador_exterior','admin') NOT NULL,
  `activo` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Indexes for dumped tables
--

--
-- Indexes for table `cosechas`
--
ALTER TABLE `cosechas`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `codigo_cosecha` (`codigo_cosecha`),
  ADD KEY `fk_cosecha_finca` (`finca_id`),
  ADD KEY `fk_cosecha_productor` (`productor_id`),
  ADD KEY `fk_cosecha_intermediario` (`intermediario_id`);

--
-- Indexes for table `cosecha_fases`
--
ALTER TABLE `cosecha_fases`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uk_cosecha_fase` (`cosecha_id`,`numero_fase`),
  ADD KEY `fk_fase_responsable` (`responsable_id`);

--
-- Indexes for table `fase_evidencias`
--
ALTER TABLE `fase_evidencias`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_evidencia_fase` (`cosecha_fase_id`),
  ADD KEY `fk_evidencia_autor` (`autor_id`);

--
-- Indexes for table `fincas`
--
ALTER TABLE `fincas`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_finca_productor` (`productor_id`),
  ADD KEY `fk_finca_region` (`region_id`);

--
-- Indexes for table `regiones`
--
ALTER TABLE `regiones`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `nombre` (`nombre`);

--
-- Indexes for table `trazabilidad_precios`
--
ALTER TABLE `trazabilidad_precios`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_precio_cosecha` (`cosecha_id`),
  ADD KEY `fk_precio_vendedor` (`vendedor_id`),
  ADD KEY `fk_precio_comprador` (`comprador_id`);

--
-- Indexes for table `usuarios`
--
ALTER TABLE `usuarios`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `email` (`email`),
  ADD KEY `fk_usuario_region` (`region_id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `cosechas`
--
ALTER TABLE `cosechas`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `cosecha_fases`
--
ALTER TABLE `cosecha_fases`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `fase_evidencias`
--
ALTER TABLE `fase_evidencias`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `fincas`
--
ALTER TABLE `fincas`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `regiones`
--
ALTER TABLE `regiones`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `trazabilidad_precios`
--
ALTER TABLE `trazabilidad_precios`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `usuarios`
--
ALTER TABLE `usuarios`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `cosechas`
--
ALTER TABLE `cosechas`
  ADD CONSTRAINT `fk_cosecha_finca` FOREIGN KEY (`finca_id`) REFERENCES `fincas` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_cosecha_intermediario` FOREIGN KEY (`intermediario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_cosecha_productor` FOREIGN KEY (`productor_id`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `cosecha_fases`
--
ALTER TABLE `cosecha_fases`
  ADD CONSTRAINT `fk_fase_cosecha` FOREIGN KEY (`cosecha_id`) REFERENCES `cosechas` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_fase_responsable` FOREIGN KEY (`responsable_id`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `fase_evidencias`
--
ALTER TABLE `fase_evidencias`
  ADD CONSTRAINT `fk_evidencia_autor` FOREIGN KEY (`autor_id`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_evidencia_fase` FOREIGN KEY (`cosecha_fase_id`) REFERENCES `cosecha_fases` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `fincas`
--
ALTER TABLE `fincas`
  ADD CONSTRAINT `fk_finca_productor` FOREIGN KEY (`productor_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_finca_region` FOREIGN KEY (`region_id`) REFERENCES `regiones` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `trazabilidad_precios`
--
ALTER TABLE `trazabilidad_precios`
  ADD CONSTRAINT `fk_precio_comprador` FOREIGN KEY (`comprador_id`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_precio_cosecha` FOREIGN KEY (`cosecha_id`) REFERENCES `cosechas` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_precio_vendedor` FOREIGN KEY (`vendedor_id`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `usuarios`
--
ALTER TABLE `usuarios`
  ADD CONSTRAINT `fk_usuario_region` FOREIGN KEY (`region_id`) REFERENCES `regiones` (`id`) ON DELETE SET NULL;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
