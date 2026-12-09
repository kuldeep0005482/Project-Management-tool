const express = require("express");
const userController = require("../controllers/userController");
const { authMiddleware } = require("../middleware/authMiddleware");
const { requireSelf } = require("../middleware/authorizeMiddleware");

const userRouter = express.Router();

// Public routes
userRouter.post("/signup", userController.signup);
userRouter.post("/login", userController.login);

// Protected routes
userRouter.use(authMiddleware);

userRouter.get("/allUsers", userController.getAllUsers);
userRouter.get("/userProfile/:id", userController.getUserProfile);
userRouter.put("/updateProfile/:id", requireSelf, userController.updateUserProfile);
userRouter.delete("/deleteProfile/:id", requireSelf, userController.deleteUserProfile);

module.exports = userRouter;