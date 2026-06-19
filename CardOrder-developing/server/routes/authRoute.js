import { register, login, logout, getMe, changePassword } from "../controllers/authController.js";
import { isAuth } from "../middlewares/isAuth.js";

export default async function authRoute(fastify) {
  fastify.post("/register", register);
  fastify.post("/login", login);
  fastify.post("/logout", logout);

  fastify.get("/me", { preHandler: isAuth }, getMe);
  
  fastify.put("/change-password", { preHandler: isAuth }, changePassword);
}

