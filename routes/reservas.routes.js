import express from "express";
import reservasController from "../controllers/reservas.controller.js";

const router = express.Router();

/* ===============================
   LISTADO DE EMPRESAS
   /reservas
================================ */
router.get("/", reservasController.listadoEmpresas);

/* ===============================
   ENTRY — EMPRESA
   /reservas/ClinicaSanJuan
================================ */
router.get("/:empresaNombre", reservasController.entryEmpresa);

/* ===============================
   PASO 1 — SERVICIO
   /reservas/ClinicaSanJuan/servicio
================================ */
router.get("/:empresaNombre/servicio", reservasController.paso1Servicio);
router.post("/:empresaNombre/servicio", reservasController.postPaso1Servicio);

/* ===============================
   PASO 2 — PROFESIONAL
   /reservas/ClinicaSanJuan/profesional
================================ */
router.get("/:empresaNombre/profesional", reservasController.paso2Profesional);
router.post("/:empresaNombre/profesional", reservasController.postPaso2Profesional);

/* ===============================
   PASO 3 — CALENDARIO
   /reservas/ClinicaSanJuan/calendario
================================ */
router.get("/:empresaNombre/calendario", reservasController.paso3Calendario);

/* AJAX — slots por fecha */
router.get("/:empresaNombre/slots", reservasController.getSlotsPorFecha);
router.post("/:empresaNombre/slot", reservasController.postPaso3Slot);

/* ===============================
   PASO 4 — CLIENTE
   /reservas/ClinicaSanJuan/cliente
================================ */
router.get("/:empresaNombre/cliente", reservasController.paso4Cliente);
router.post("/:empresaNombre/cliente", reservasController.postPaso4Cliente);

/* ===============================
   PASO 5 — CONFIRMAR
   /reservas/ClinicaSanJuan/confirmar
================================ */
router.get("/:empresaNombre/confirmar", reservasController.confirmar);
router.post("/:empresaNombre/confirmar", reservasController.confirmarPost);

/* ===============================
   PASO 6 — ÉXITO
   /reservas/ClinicaSanJuan/exito
================================ */
router.get("/:empresaNombre/exito", reservasController.exito);

/* ===============================
   CANCELAR
================================ */
router.get("/:empresaNombre/cancelar", reservasController.cancelar);

export default router;
