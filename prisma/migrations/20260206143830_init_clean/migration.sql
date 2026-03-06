-- CreateEnum
CREATE TYPE "estado_general" AS ENUM ('ACTIVO', 'INACTIVO');

-- CreateEnum
CREATE TYPE "estado_turno" AS ENUM ('PENDIENTE', 'CONFIRMADO', 'CANCELADO', 'ATENDIDO', 'NO_ASISTIO');

-- CreateEnum
CREATE TYPE "rol_usuario" AS ENUM ('SUPERADMIN', 'ADMIN', 'STAFF', 'PROFESIONAL');

-- CreateTable
CREATE TABLE "agenda_slot" (
    "slot_id" BIGSERIAL NOT NULL,
    "profesional_id" BIGINT NOT NULL,
    "fecha" TEXT NOT NULL,
    "hora_inicio" TEXT NOT NULL,
    "hora_fin" TEXT NOT NULL,
    "disponible" BOOLEAN DEFAULT true,

    CONSTRAINT "agenda_slot_pkey" PRIMARY KEY ("slot_id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "audit_id" BIGSERIAL NOT NULL,
    "tabla" VARCHAR(50),
    "accion" VARCHAR(20),
    "registro_id" BIGINT,
    "usuario" VARCHAR(100),
    "fecha" TEXT,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("audit_id")
);

-- CreateTable
CREATE TABLE "clientes" (
    "cliente_id" BIGSERIAL NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "apellido" VARCHAR(100) NOT NULL,
    "telefono" VARCHAR(20),
    "email" VARCHAR(150),
    "observaciones" TEXT,
    "estado" "estado_general" DEFAULT 'ACTIVO',
    "creado_en" TEXT,
    "actualizado_en" TEXT,
    "empresa_id" BIGINT,

    CONSTRAINT "clientes_pkey" PRIMARY KEY ("cliente_id")
);

-- CreateTable
CREATE TABLE "profesional_bloqueo" (
    "bloqueo_id" BIGSERIAL NOT NULL,
    "profesional_id" BIGINT NOT NULL,
    "fecha" TEXT NOT NULL,
    "hora_inicio" TEXT,
    "hora_fin" TEXT,
    "motivo" VARCHAR(200),
    "creado_en" TEXT,

    CONSTRAINT "profesional_bloqueo_pkey" PRIMARY KEY ("bloqueo_id")
);

-- CreateTable
CREATE TABLE "profesional_horario" (
    "horario_id" BIGSERIAL NOT NULL,
    "profesional_id" BIGINT NOT NULL,
    "dia_semana" INTEGER NOT NULL,
    "hora_inicio" TEXT NOT NULL,
    "hora_fin" TEXT NOT NULL,
    "estado" "estado_general" DEFAULT 'ACTIVO',

    CONSTRAINT "profesional_horario_pkey" PRIMARY KEY ("horario_id")
);

-- CreateTable
CREATE TABLE "profesional_servicio" (
    "profesional_id" BIGINT NOT NULL,
    "servicio_id" BIGINT NOT NULL,

    CONSTRAINT "profesional_servicio_pkey" PRIMARY KEY ("profesional_id","servicio_id")
);

-- CreateTable
CREATE TABLE "profesionales" (
    "profesional_id" BIGSERIAL NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "apellido" VARCHAR(100) NOT NULL,
    "especialidad" VARCHAR(100),
    "estado" "estado_general" DEFAULT 'ACTIVO',
    "creado_en" TEXT,
    "empresa_id" BIGINT NOT NULL,

    CONSTRAINT "profesionales_pkey" PRIMARY KEY ("profesional_id")
);

-- CreateTable
CREATE TABLE "servicios" (
    "servicio_id" BIGSERIAL NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "descripcion" TEXT,
    "duracion_minutos" INTEGER NOT NULL,
    "precio" DECIMAL(12,2) NOT NULL,
    "estado" "estado_general" DEFAULT 'ACTIVO',
    "creado_en" TEXT,
    "empresa_id" BIGINT NOT NULL,

    CONSTRAINT "servicios_pkey" PRIMARY KEY ("servicio_id")
);

-- CreateTable
CREATE TABLE "turno_cancelacion" (
    "cancelacion_id" BIGSERIAL NOT NULL,
    "turno_id" BIGINT NOT NULL,
    "motivo" TEXT,
    "cancelado_en" TEXT,

    CONSTRAINT "turno_cancelacion_pkey" PRIMARY KEY ("cancelacion_id")
);

-- CreateTable
CREATE TABLE "turno_servicio" (
    "turno_servicio_id" BIGSERIAL NOT NULL,
    "turno_id" BIGINT NOT NULL,
    "servicio_id" BIGINT NOT NULL,
    "precio" DECIMAL(12,2) NOT NULL,
    "duracion_minutos" INTEGER NOT NULL,

    CONSTRAINT "turno_servicio_pkey" PRIMARY KEY ("turno_servicio_id")
);

-- CreateTable
CREATE TABLE "turnos" (
    "turno_id" BIGSERIAL NOT NULL,
    "cliente_id" BIGINT NOT NULL,
    "profesional_id" BIGINT NOT NULL,
    "slot_id" BIGINT,
    "fecha" TEXT NOT NULL,
    "hora_inicio" TEXT NOT NULL,
    "hora_fin" TEXT NOT NULL,
    "estado" "estado_turno" DEFAULT 'PENDIENTE',
    "observaciones" TEXT,
    "creado_en" TEXT,
    "empresa_id" BIGINT NOT NULL,

    CONSTRAINT "turnos_pkey" PRIMARY KEY ("turno_id")
);

-- CreateTable
CREATE TABLE "usuarios" (
    "usuario_id" BIGSERIAL NOT NULL,
    "username" VARCHAR(100) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "rol" "rol_usuario" NOT NULL,
    "estado" "estado_general" DEFAULT 'ACTIVO',
    "empresa_id" BIGINT NOT NULL,
    "profesional_id" BIGINT,
    "creado_en" TEXT,
    "actualizado_en" TEXT,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("usuario_id")
);

-- CreateTable
CREATE TABLE "empresas" (
    "empresa_id" BIGSERIAL NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "ruc" VARCHAR(50),
    "estado" "estado_general" DEFAULT 'ACTIVO',
    "creado_en" TEXT,

    CONSTRAINT "empresas_pkey" PRIMARY KEY ("empresa_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ux_slot_unico" ON "agenda_slot"("profesional_id", "fecha", "hora_inicio", "hora_fin");

-- CreateIndex
CREATE INDEX "idx_cliente_telefono" ON "clientes"("telefono");

-- CreateIndex
CREATE INDEX "idx_cliente_empresa" ON "clientes"("empresa_id");

-- CreateIndex
CREATE INDEX "idx_bloqueo_prof_fecha" ON "profesional_bloqueo"("profesional_id", "fecha");

-- CreateIndex
CREATE INDEX "idx_horario_profesional" ON "profesional_horario"("profesional_id", "dia_semana");

-- CreateIndex
CREATE INDEX "idx_servicio_estado" ON "servicios"("estado");

-- CreateIndex
CREATE INDEX "idx_servicio_empresa" ON "servicios"("empresa_id");

-- CreateIndex
CREATE INDEX "idx_turno_fecha" ON "turnos"("fecha");

-- CreateIndex
CREATE INDEX "idx_turno_profesional" ON "turnos"("profesional_id");

-- CreateIndex
CREATE INDEX "idx_turno_empresa" ON "turnos"("empresa_id");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_username_key" ON "usuarios"("username");

-- CreateIndex
CREATE INDEX "idx_usuario_rol" ON "usuarios"("rol");

-- CreateIndex
CREATE INDEX "idx_usuario_estado" ON "usuarios"("estado");

-- CreateIndex
CREATE INDEX "idx_usuario_empresa" ON "usuarios"("empresa_id");

-- CreateIndex
CREATE UNIQUE INDEX "empresas_ruc_key" ON "empresas"("ruc");

-- AddForeignKey
ALTER TABLE "agenda_slot" ADD CONSTRAINT "agenda_slot_profesional_id_fkey" FOREIGN KEY ("profesional_id") REFERENCES "profesionales"("profesional_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("empresa_id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "profesional_bloqueo" ADD CONSTRAINT "profesional_bloqueo_profesional_id_fkey" FOREIGN KEY ("profesional_id") REFERENCES "profesionales"("profesional_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "profesional_horario" ADD CONSTRAINT "profesional_horario_profesional_id_fkey" FOREIGN KEY ("profesional_id") REFERENCES "profesionales"("profesional_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "profesional_servicio" ADD CONSTRAINT "profesional_servicio_profesional_id_fkey" FOREIGN KEY ("profesional_id") REFERENCES "profesionales"("profesional_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "profesional_servicio" ADD CONSTRAINT "profesional_servicio_servicio_id_fkey" FOREIGN KEY ("servicio_id") REFERENCES "servicios"("servicio_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "profesionales" ADD CONSTRAINT "profesionales_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("empresa_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "servicios" ADD CONSTRAINT "servicios_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("empresa_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "turno_cancelacion" ADD CONSTRAINT "turno_cancelacion_turno_id_fkey" FOREIGN KEY ("turno_id") REFERENCES "turnos"("turno_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "turno_servicio" ADD CONSTRAINT "turno_servicio_servicio_id_fkey" FOREIGN KEY ("servicio_id") REFERENCES "servicios"("servicio_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "turno_servicio" ADD CONSTRAINT "turno_servicio_turno_id_fkey" FOREIGN KEY ("turno_id") REFERENCES "turnos"("turno_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("empresa_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "clientes"("cliente_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_profesional_id_fkey" FOREIGN KEY ("profesional_id") REFERENCES "profesionales"("profesional_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_slot_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "agenda_slot"("slot_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("empresa_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_profesional_id_fkey" FOREIGN KEY ("profesional_id") REFERENCES "profesionales"("profesional_id") ON DELETE SET NULL ON UPDATE NO ACTION;
