import { Router } from "express";
import * as agendaSlotController from "../controllers/agenda_slot.controller.js";

const router = Router();

// Listado de slots
router.get("/", agendaSlotController.index);

// Formulario create
router.get("/create", agendaSlotController.createForm);
router.post("/", agendaSlotController.store);

// Formulario edit
router.get("/edit/:id", agendaSlotController.editForm);
router.post("/edit/:id", agendaSlotController.update);

// Delete slot
router.post("/delete/:id", agendaSlotController.destroy);

export default router;
