import { Router } from "express";
import * as bloqueoController from "../controllers/profesional_bloqueo.controller.js";

const router = Router();

// Listado
router.get("/", bloqueoController.index);

// Formulario create/edit
router.get("/nuevo", bloqueoController.createForm);
router.post("/", bloqueoController.store);
router.get("/:id/editar", bloqueoController.editForm);
router.post("/:id", bloqueoController.update);

// Delete
router.post("/:id/eliminar", bloqueoController.destroy);

export default router;
