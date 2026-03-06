import { Router } from "express";
import * as clientesController from "../controllers/clientes.controller.js";

const router = Router();

router.get("/", clientesController.index);
router.get("/nuevo", clientesController.createForm);
router.post("/", clientesController.store);
router.get("/:id", clientesController.show);
router.get("/:id/editar", clientesController.editForm);
router.post("/:id", clientesController.update);
router.post("/:id/eliminar", clientesController.destroy);

export default router;
