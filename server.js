const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();

app.use(cors());
app.use(express.json());

// MongoDB connect
mongoose.connect('mongodb://127.0.0.1:27017/shieldx')
  .then(() => console.log("MongoDB Connected"))
  .catch(err => console.log(err));

// Schema
const DataSchema = new mongoose.Schema({
  name: String,
  value: String
});

const Data = mongoose.model('Data', DataSchema);

// API
app.post('/save', async (req, res) => {
  const newData = new Data(req.body);
  await newData.save();
  res.json({ message: "Saved" });
});

app.listen(5000, () => console.log("Server running on 5000"));


const activitySchema = new mongoose.Schema({
  userId: {
    type: String,
    required: true
  },
  action: {
    type: String,   // e.g. "CLICK", "SAVE", "DELETE"
    required: true
  },
  data: {
    type: Object    // store any extra info
  },
  device: {
    type: String    // browser/device info
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const Activity = mongoose.model('Activity', activitySchema);
app.post('/activity', async (req, res) => {
  try {
    const activity = new Activity(req.body);
    await activity.save();
    res.json({ message: "Activity stored" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.post('/activity', async (req, res) => {
  try {
    const activity = new Activity(req.body);
    await activity.save();
    res.json({ message: "Activity stored" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
const express = require("express");
const mongoose = require("mongoose");

app.use(express.json()); // VERY IMPORTANT

// Schema
const UrlSchema = new mongoose.Schema({
    url: String,
    date: { type: Date, default: Date.now }
});

const Url = mongoose.model("Url", UrlSchema);

// Route
app.post("/save-url", async (req, res) => {
    try {
        const newUrl = new Url({
            url: req.body.url
        });

        await newUrl.save();

        res.json({ message: "Saved successfully" });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Error saving data" });
    }
});