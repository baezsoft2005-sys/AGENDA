import { Router } from "express";
import * as serviciosController from "../controllers/servicios.controller.js";

const router = Router();

router.get("/", serviciosController.index);
router.get("/nuevo", serviciosController.createForm);
router.post("/", serviciosController.store);
router.get("/:id/editar", serviciosController.editForm);
router.post("/:id/editar", serviciosController.update);
router.post("/:id/eliminar", serviciosController.destroy);

export default router;
