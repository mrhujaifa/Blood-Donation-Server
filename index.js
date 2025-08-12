const express = require("express");
const cors = require("cors");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const dotenv = require("dotenv");
const admin = require("firebase-admin");

dotenv.config();
const stripe = require("stripe")(process.env.STRIPE_KEY);

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const serviceAccount = require("./firebase-admin-key.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@mrerror.rtui0rj.mongodb.net/?retryWrites=true&w=majority&appName=MrError`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

// custom middleware
const verifyFBToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).send({ message: "unauthorized access" });
  }

  const token = authHeader.split(" ")[1];
  if (!token) {
    return res.status(401).send({ message: "unauthorized access" });
  }

  try {
    const decoded = await admin.auth().verifyIdToken(token);
    req.decoded = decoded;
    next();
  } catch (error) {
    return res.status(403).send({ message: "forbidden access" });
  }
};

async function main() {
  try {
    const usersCollection = client.db("Blood-Donation-App").collection("users");
    const donationRequestCollection = client
      .db("Blood-Donation-App")
      .collection("donationRequest");
    const blogsCollection = client.db("Blood-Donation-App").collection("Blogs");
    const paymentsCollection = client
      .db("Blood-Donation-App")
      .collection("payments");

    app.get("/", (req, res) => {
      res.send("Blood Donation Server is running");
    });

    app.post("/users", verifyFBToken, async (req, res) => {
      const regNewUser = req.body;
      const result = await usersCollection.insertOne(regNewUser);
      res.status(201).send(result);
    });
    // Assuming Express.js and MongoDB or any DB you use

    app.get("/users", verifyFBToken, async (req, res) => {
      const email = req.query.email;

      try {
        if (email) {
          const user = await usersCollection.findOne({ email });
          if (!user) {
            return res.status(404).json({ message: "User not found" });
          }
          return res.json(user); // return full user object
        } else {
          const users = await usersCollection.find().toArray();
          return res.json(users);
        }
      } catch (error) {
        console.error("Error fetching user(s):", error);
        res.status(500).json({ message: "Internal server error" });
      }
    });

    app.get("/users", verifyFBToken, async (req, res) => {
      const email = req.query.email;

      if (email) {
        const user = await usersCollection.findOne({ email });
        if (!user) {
          return res.status(404).json({ message: "User not found" });
        }
        return res.json(user);
      } else {
        const users = await usersCollection.find().toArray();
        return res.json(users);
      }
    });

    app.post("/donation-request", verifyFBToken, async (req, res) => {
      const newDonationRequest = req.body;
      const result = await donationRequestCollection.insertOne(
        newDonationRequest
      );
      res.status(201).send(result);
    });

    app.get("/donation-request/:id", async (req, res) => {
      const { id } = req.params;

      if (!ObjectId.isValid(id)) {
        return res.status(400).json({ error: "Invalid ID format" });
      }

      const request = await donationRequestCollection.findOne({
        _id: new ObjectId(id),
      });
      if (!request) {
        return res.status(404).json({ error: "Donation request not found" });
      }
      res.json(request);
    });

    app.patch("/donation-request/:id", verifyFBToken, async (req, res) => {
      const { id } = req.params;
      const { status, donorName, donorEmail } = req.body;

      const updateResult = await donationRequestCollection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            status,
            donorName,
            donorEmail,
          },
        }
      );

      app.patch("/donation-request/:id", async (req, res) => {
        const { id } = req.params;
        console.log(id);
        const updateData = req.body;
        console.log(updateData);

        try {
          const result = await donationRequestCollection.updateOne(
            { _id: new ObjectId(id) },
            { $set: updateData }
          );

          if (result.matchedCount === 0) {
            return res
              .status(404)
              .json({ error: "Donation request not found" });
          }

          res
            .status(200)
            .json({ message: "Donation request updated successfully" });
        } catch (error) {
          console.error("Update error:", error);
          res.status(500).json({ error: "Internal server error" });
        }
      });

      if (updateResult.modifiedCount === 0) {
        return res
          .status(404)
          .send({ error: "Donation request not found or not updated" });
      }

      res.send({ message: "Donation confirmed" });
    });

    app.delete("/donation-request/:id", verifyFBToken, async (req, res) => {
      const { id } = req.params;

      if (!ObjectId.isValid(id)) {
        return res.status(400).json({ error: "Invalid ID format" });
      }

      try {
        const result = await donationRequestCollection.deleteOne({
          _id: new ObjectId(id),
        });

        if (result.deletedCount === 0) {
          return res.status(404).json({ error: "Donation request not found" });
        }

        res
          .status(200)
          .json({ message: "Donation request deleted successfully" });
      } catch (error) {
        console.error("Delete error:", error);
        res.status(500).json({ error: "Internal server error" });
      }
    });

    app.get("/donation-request", async (req, res) => {
      const email = req.query.email;
      const filter = email ? { requesterEmail: email } : {};
      const result = await donationRequestCollection.find(filter).toArray();
      res.send(result);
    });

    app.get("/users/admin", verifyFBToken, async (req, res) => {
      const email = req.query.email;

      if (!email) {
        return res.status(400).send({ error: "Email is required" });
      }

      const user = await usersCollection.findOne({ email });
      const isAdmin = user?.role === "admin";

      res.send({ admin: isAdmin });
    });

    app.get("/users/volunteer", verifyFBToken, async (req, res) => {
      const email = req.query.email;

      if (!email) {
        return res.status(400).send({ error: "Email is required" });
      }

      const user = await usersCollection.findOne({ email });
      const isVolunteer = user?.role === "volunteer";

      res.send({ volunteer: isVolunteer });
    });

    app.get("/admin/stats", verifyFBToken, async (req, res) => {
      const totalUsers = await usersCollection.countDocuments({
        role: "donor",
      });
      const totalFundsResult = await donationRequestCollection
        .aggregate([{ $group: { _id: null, total: { $sum: "$amount" } } }])
        .toArray();
      const totalFunds = totalFundsResult[0]?.total || 0;
      const totalRequests = await donationRequestCollection.countDocuments();

      res.send({ totalUsers, totalFunds, totalRequests });
    });

    app.patch("/users/status/:id", verifyFBToken, async (req, res) => {
      const id = req.params.id;
      const { status } = req.body;

      const result = await usersCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { status } }
      );
      res.send(result);
    });

    app.patch("/users/admin/role/:id", verifyFBToken, async (req, res) => {
      const id = req.params.id;
      const { role } = req.body;

      const result = await usersCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { role } }
      );
      res.send(result);
    });

    app.patch("/users/volunteer/role/:id", verifyFBToken, async (req, res) => {
      const id = req.params.id;
      const { role } = req.body;

      const result = await usersCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { role } }
      );
      res.send(result);
    });

    app.post("/blogs", verifyFBToken, async (req, res) => {
      const {
        title,
        thumbnail,
        content,
        createdAt,
        status,
        CreateBy,
        creatorName,
        creatorImage,
      } = req.body;

      if (!title || !thumbnail || !content || !createdAt || !status) {
        return res.status(400).json({ message: "Missing required fields" });
      }

      const newBlog = {
        title,
        thumbnail,
        content,
        createdAt: new Date(createdAt),
        updatedAt: new Date(),
        status,
        CreateBy,
        creatorName,
        creatorImage,
      };

      const result = await blogsCollection.insertOne(newBlog);
      res.status(201).send({
        message: "Blog created successfully",
        insertedId: result.insertedId,
      });
    });

    app.get("/blogs", async (req, res) => {
      const blogs = await blogsCollection.find().toArray();
      res.status(200).json(blogs);
    });

    app.get("/blogs/:id", async (req, res) => {
      const id = req.params.id;
      const blog = await blogsCollection.findOne({ _id: new ObjectId(id) });
      res.send(blog);
    });

    app.patch("/blogs/:id", verifyFBToken, async (req, res) => {
      const id = req.params.id;
      const updateFields = req.body;

      const result = await blogsCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updateFields }
      );

      if (result.matchedCount === 0) {
        return res.status(404).json({ message: "Blog not found" });
      }

      res.json({
        message: "Blog updated",
        modifiedCount: result.modifiedCount,
      });
    });

    app.delete("/blogs/:id", verifyFBToken, async (req, res) => {
      const id = req.params.id;

      const result = await blogsCollection.deleteOne({
        _id: new ObjectId(id),
      });

      if (result.deletedCount === 0) {
        return res.status(404).json({ message: "Blog not found" });
      }

      res.json({ message: "Blog deleted" });
    });

    app.put("/blogs/:id", verifyFBToken, async (req, res) => {
      const { id } = req.params;
      const { title, thumbnail, content } = req.body;

      const result = await blogsCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { title, thumbnail, content } }
      );

      if (result.modifiedCount > 0) {
        res.status(200).send({ message: "Blog updated successfully" });
      } else {
        res.status(404).send({ error: "Blog not found or not updated" });
      }
    });

    app.post("/create-payment-intent", async (req, res) => {
      const { amount } = req.body;

      const paymentIntent = await stripe.paymentIntents.create({
        amount,
        currency: "usd",
        payment_method_types: ["card"],
      });

      res.send({ clientSecret: paymentIntent.client_secret });
    });

    app.get("/payments", verifyFBToken, async (req, res) => {
      const email = req.query.email;
      const payments = await paymentsCollection
        .find({ email })
        .sort({ date: -1 })
        .toArray();
      res.send(payments);
    });

    app.post("/fundings", verifyFBToken, async (req, res) => {
      const { name, email, amount, transactionId } = req.body;

      const fundData = {
        name,
        email,
        amount,
        transactionId,
        date: new Date(),
      };

      const result = await paymentsCollection.insertOne(fundData);

      res.status(201).json({
        success: true,
        message: "Funding recorded.",
        data: result,
      });
    });

    app.get("/fundings", verifyFBToken, async (req, res) => {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 5;
      const skip = (page - 1) * limit;

      const fundings = await paymentsCollection
        .find()
        .sort({ date: -1 })
        .skip(skip)
        .limit(limit)
        .toArray();

      const total = await paymentsCollection.countDocuments();
      res.send({ data: fundings, total });
    });

    app.listen(port, () => {
      console.log(`🚀 Server running at http://localhost:${port}`);
    });
  } catch (error) {
    console.error("❌ Error connecting to MongoDB:", error);
  }
}

main().catch(console.error);
