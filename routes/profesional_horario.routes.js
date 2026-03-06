import express from "express";
import * as controlador from "../controllers/profesional_horario.controller.js";
const router = express.Router();

router.get("/", controlador.index);
router.get("/create", controlador.createForm);
router.post("/create", controlador.store);
router.get("/edit/:id", controlador.editForm);
router.post("/edit/:id", controlador.update);
router.post("/eliminar_slots", controlador.eliminarSlotsPorFecha);
router.post("/delete/:id", controlador.destroy);
// Generar slots desde horarios recurrentes
router.post("/generar-slots", controlador.generarSlots);

export default router;
