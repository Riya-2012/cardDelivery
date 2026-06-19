import {
    createGraphic,
    getAllGraphics,
    getGraphic,
    updateGraphic,
    deleteGraphic,
} from "../controllers/graphicController.js";
import { isAuth } from "../middlewares/isAuth.js";
import { allowRoles } from "../middlewares/allowRoles.js";

export default async function graphicRoute(fastify) {
    fastify.get("/", getAllGraphics);
    fastify.post("/", { preHandler: [isAuth, allowRoles("graphic")] }, createGraphic);
    fastify.get("/:id", getGraphic);
    fastify.put("/:id", { preHandler: [isAuth, allowRoles("graphic")] }, updateGraphic);
    fastify.delete("/:id", { preHandler: [isAuth, allowRoles("admin")] }, deleteGraphic);
}
