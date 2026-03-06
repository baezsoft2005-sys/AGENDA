import { Router } from "express";
import * as profesionalServicioController from "../controllers/profesional_servicio.controller.js";

const router = Router();

// Formulario de asignación de servicios
router.get("/:id/servicios", profesionalServicioController.form);

// Actualizar servicios asignados
router.post("/:id/servicios", profesionalServicioController.update);

export default router;
