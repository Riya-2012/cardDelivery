import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import User from "./models/User.js";

const users = [
  {
    firstName: "Admin",
    lastName: "User",
    mobile: 9876543210,
    username: "admin",
    email: "riyasharma28843@gmail.com",
    role: "admin",
    password: "123456",
  },
  {
    firstName: "Sale",
    lastName: "User",
    mobile: 9876543211,
    username: "sale",
    email: "riyasharma150819@gmail.com",
    role: "sale",
    password: "123456",
  },
  {
    firstName: "Account",
    lastName: "User",
    mobile: 9876543212,
    username: "account",
    email: "mansiyadavgkp@gmail.com",
    role: "account",
    password: "123456",
  },
  {
    firstName: "Graphic",
    lastName: "User",
    mobile: 9876543213,
    username: "graphic",
    email: "dev.mansiyadav@gmail.com",
    role: "graphic",
    password: "123456",
  },
  {
    firstName: "Customer",
    lastName: "User",
    mobile: 9876543214,
    username: "customer",
    email: "riya.sharma@infosware.in",
    role: "customer",
    password: "123456",
  },
];

const seedUsers = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    await User.deleteMany({
      email: {
        $in: [
          "riyasharma28843@gmail.com",
          "riyasharma150819@gmail.com",
          "mansiyadavgkp@gmail.com",
          "dev.mansiyadav@gmail.com",
          "riya.sharma@infosware.in",
        ],
      },
    });

    await User.create(users);

    console.log("✅ All users created successfully");
    process.exit(0);
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
};

seedUsers();