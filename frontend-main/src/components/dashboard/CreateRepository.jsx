import React, { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../authContext";
import "./createRepository.css";

const CreateRepository = () => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const { currentUser } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    if (!name.trim()) {
      setError("Repository name is required");
      setLoading(false);
      return;
    }

    try {
      const res = await axios.post("http://localhost:3000/repo/create", {
        name: name.trim(),
        description: description.trim(),
        visibility,
        owner: currentUser,
      });

      if (res.data) {
        setSuccess("Repository created successfully!");
        setName("");
        setDescription("");
        setVisibility(true);
        setTimeout(() => {
          navigate("/");
        }, 1500);
      }
    } catch (err) {
      if (err.response?.data?.message) {
        setError(err.response.data.message);
      } else {
        setError("Failed to create repository. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="create-repo-container">
      <h2>Create a New Repository</h2>
      {error && <div className="error-message">{error}</div>}
      {success && <div className="success-message">{success}</div>}
      <form onSubmit={handleSubmit} className="create-repo-form">
        <div className="form-group">
          <label htmlFor="name">Repository Name *</label>
          <input
            type="text"
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter repository name"
            required
          />
        </div>
        <div className="form-group">
          <label htmlFor="description">Description</label>
          <textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Enter repository description (optional)"
            rows={4}
          />
        </div>
        <div className="form-group">
          <label>
            <input
              type="checkbox"
              checked={visibility}
              onChange={(e) => setVisibility(e.target.checked)}
            />
            Make this repository public
          </label>
        </div>
        <button type="submit" disabled={loading} className="create-btn">
          {loading ? "Creating..." : "Create Repository"}
        </button>
      </form>
    </div>
  );
};

export default CreateRepository;