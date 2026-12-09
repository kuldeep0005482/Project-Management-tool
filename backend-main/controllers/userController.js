const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const User = require("../models/userModel");
const { z } = require("zod");

const signupSchema = z.object({
  username: z.string().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/),
  email: z.string().email(),
  password: z.string().min(8),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const updateProfileSchema = z.object({
  email: z.string().email().optional(),
  password: z.string().min(8).optional(),
}).refine(data => data.email || data.password, {
  message: "At least one field (email or password) must be provided",
});

async function signup(req, res) {
  const parseResult = signupSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid input",
        details: parseResult.error.flatten().fieldErrors,
      },
    });
  }

  const { username, password, email } = parseResult.data;

  try {
    const existingUser = await User.findOne({ $or: [{ username }, { email }] });
    if (existingUser) {
      const field = existingUser.username === username ? "username" : "email";
      return res.status(409).json({
        error: { code: "DUPLICATE", message: `${field} already exists`, field },
      });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new User({
      username,
      password: hashedPassword,
      email,
      repositories: [],
      followedUsers: [],
      starRepos: [],
    });

    await newUser.save();

    const token = jwt.sign(
      { id: newUser._id },
      process.env.JWT_SECRET_KEY,
      { expiresIn: "1h" }
    );

    res.status(201).json({ token, userId: newUser._id.toString() });
  } catch (err) {
    console.error("Error during signup:", err.message);
    if (err.code === 11000) {
      const field = Object.keys(err.keyPattern)[0];
      return res.status(409).json({
        error: { code: "DUPLICATE", message: `${field} already exists`, field },
      });
    }
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function login(req, res) {
  const parseResult = loginSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid input",
        details: parseResult.error.flatten().fieldErrors,
      },
    });
  }

  const { email, password } = parseResult.data;

  try {
    const user = await User.findOne({ email }).select("+password");
    if (!user) {
      return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Invalid credentials" } });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Invalid credentials" } });
    }

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET_KEY, {
      expiresIn: "1h",
    });

    res.json({ token, userId: user._id.toString() });
  } catch (err) {
    console.error("Error during login:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function getAllUsers(req, res) {
  try {
    const users = await User.find({}).select("-password");
    res.json(users);
  } catch (err) {
    console.error("Error during fetching:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function getUserProfile(req, res) {
  const currentID = req.params.id;

  try {
    const user = await User.findById(currentID).select("-password");
    if (!user) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "User not found" } });
    }

    res.json(user);
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Invalid user ID" } });
    }
    console.error("Error during fetching:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function updateUserProfile(req, res) {
  const currentID = req.params.id;

  const parseResult = updateProfileSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid input",
        details: parseResult.error.flatten().fieldErrors,
      },
    });
  }

  const { email, password } = parseResult.data;

  try {
    const updateFields = {};
    if (email) updateFields.email = email;
    if (password) {
      const salt = await bcrypt.genSalt(10);
      updateFields.password = await bcrypt.hash(password, salt);
    }

    const user = await User.findByIdAndUpdate(
      currentID,
      { $set: updateFields },
      { new: true, runValidators: true }
    ).select("-password");

    if (!user) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "User not found" } });
    }

    res.json(user);
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Invalid user ID" } });
    }
    if (err.code === 11000) {
      const field = Object.keys(err.keyPattern)[0];
      return res.status(409).json({
        error: { code: "DUPLICATE", message: `${field} already exists`, field },
      });
    }
    console.error("Error during updating:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function deleteUserProfile(req, res) {
  const currentID = req.params.id;

  try {
    const result = await User.findByIdAndDelete(currentID);

    if (!result) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "User not found" } });
    }

    res.json({ message: "User Profile Deleted!" });
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Invalid user ID" } });
    }
    console.error("Error during deletion:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

module.exports = {
  getAllUsers,
  signup,
  login,
  getUserProfile,
  updateUserProfile,
  deleteUserProfile,
};