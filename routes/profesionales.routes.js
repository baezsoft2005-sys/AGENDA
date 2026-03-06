// routes/profesionales.js
import express from "express";
import * as controller from "../controllers/profesionales.controller.js";
import { authorizeRoles } from "../middlewares/empresa.js";

const router = express.Router();

// Solo ADMIN y SUPERADMIN pueden acceder a estas rutas
router.use(authorizeRoles("ADMIN", "SUPERADMIN"));

router.get("/", controller.index);
router.get("/nuevo", controller.createForm);
router.post("/create", controller.store);
router.get("/:id/editar", controller.editForm);
router.post("/:id", controller.update);
router.post("/:id/eliminar", controller.destroy);

router.get("/:id", controller.show);

export default router;