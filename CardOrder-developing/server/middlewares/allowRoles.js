export const allowRoles = (...roles) => {
    return async (request, reply) => {
        if (!roles.includes(request.user.role)) {
            return reply.code(403).send({
                message: "Access denied",
            });
        }
    };
};
