import {
    getAllUsers,
    getUser,
    registerUser,
    updateUser,
    deleteUser,
} from "../controllers/userController.js";

import { isAuth } from "../middlewares/isAuth.js";
import { allowRoles } from "../middlewares/allowRoles.js";

async function userRoute(fastify) {

    // 🔐 ADMIN ONLY
    fastify.get(
        "/users",
        { preHandler: [isAuth, allowRoles("admin")] },
        getAllUsers
    );

    // 🔐 ADMIN ONLY
    fastify.get(
        "/user/:id",
        { preHandler: [isAuth, allowRoles("admin")] },
        getUser
    );

    // 🔐 ADMIN ONLY (create user)
    fastify.post(
        "/user",
        { preHandler: [isAuth, allowRoles("admin")] },
        registerUser
    );

    // 🔐 ADMIN ONLY (update user)
    fastify.put(
        "/user/:id",
        { preHandler: [isAuth, allowRoles("admin")] },
        updateUser
    );

    // 🔐 ADMIN ONLY (delete user)
    fastify.delete(
        "/user/:id",
        { preHandler: [isAuth, allowRoles("admin")] },
        deleteUser
    );
}

export default userRoute;
