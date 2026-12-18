const { body, validationResult } = require("express-validator");
const express = require('express');
const bcryptjs = require('bcryptjs');
const jwt = require('jsonwebtoken');
const connectToDatabase = require('../models/db');
const router = express.Router();
const dotenv = require('dotenv');
const logger = require('../logger');

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET;

router.post('/register', async (req, res) => {
    try {
        const db = await connectToDatabase();
        const collection = db.collection("users");

        const { email, firstName, lastName, password } = req.body;

        if (!email || !firstName || !lastName || !password) {
            return res.status(400).json({
                error: 'All fields are required'
            });
        }

        const existingEmail = await collection.findOne({ email });

        if (existingEmail) {
            logger.error('Email id already exists');
            return res.status(400).json({
                error: 'Email id already exists'
            });
        }

        const salt = await bcryptjs.genSalt(10);
        const hash = await bcryptjs.hash(password, salt);

        const newUser = await collection.insertOne({
            email,
            firstName,
            lastName,
            password: hash,
            createdAt: new Date()
        });

        const payload = {
            user: {
                id: newUser.insertedId
            }
        };

        const authtoken = jwt.sign(payload, JWT_SECRET);

        logger.info('User registered successfully');

        res.json({ authtoken, email });

    } catch (e) {
        logger.error(e);
        return res.status(500).send('Internal server error');
    }
});


// Login Endpoint
router.post('/login', async (req, res) => {
    try {
        const db = await connectToDatabase();
        const collection = db.collection("users");

        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                error: 'Email and password are required'
            });
        }

        const theUser = await collection.findOne({ email });

        if (!theUser) {
            logger.error('User not found');
            return res.status(404).json({
                error: 'User not found'
            });
        }

        const result = await bcryptjs.compare(
            password, theUser.password
        );

        if (!result) {
            logger.error('Passwords do not match');
            return res.status(404).json({
                error: 'Wrong password'
            });
        }

        const payload = {
            user: {
                id: theUser._id.toString()
            }
        };

        const userName = theUser.firstName;
        const userEmail = theUser.email;

        const authtoken = jwt.sign(payload, JWT_SECRET);

        logger.info('User logged in successfully');

        return res.status(200).json({
            authtoken,
            userName,
            userEmail
        });

    } catch (e) {
        logger.error(e);
        return res.status(500).json({
            error: 'Internal server error'
        });
    }
});


// Update User Profile API
router.put('/update', [
    body('name').optional().isString().trim().notEmpty(),
    body('firstName').optional().isString().trim().notEmpty()
], async (req, res) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }

    try {
        const email = req.headers.email;

        if (!email) {
            return res.status(400).json({
                error: "Email not found in the request headers"
            });
        }

        const db = await connectToDatabase();
        const collection = db.collection("users");

        const existingUser = await collection.findOne({ email });

        if (!existingUser) {
            return res.status(404).json({
                error: "User not found"
            });
        }

        const firstName = req.body.name ?? req.body.firstName;

        if (!firstName) {
            return res.status(400).json({
                error: "Name is required"
            });
        }

        const updatedUser = await collection.findOneAndUpdate(
            { email },
            {
                $set: {
                    firstName: firstName,
                    updatedAt: new Date()
                }
            },
            { returnDocument: 'after' }
        );

        const payload = {
            user: {
                id: updatedUser._id.toString()
            }
        };

        const authtoken = jwt.sign(payload, JWT_SECRET);

        logger.info('User updated successfully');

        res.json({ authtoken });
    } catch (error) {
        logger.error(error);
        return res.status(500).send("Internal Server Error");
    }
});

module.exports = router;
