const notFound = (req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found"
  });
};

const errorHandler = (error, req, res, next) => {
  console.error("Server Error:", error.message);

  if (error.name === "CastError" || error.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      message: "Invalid request data"
    });
  }

  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "A record with these details already exists"
    });
  }

  if (error.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON body"
    });
  }

  return res.status(500).json({
    success: false,
    message: "Something went wrong on the server"
  });
};

module.exports = { notFound, errorHandler };
