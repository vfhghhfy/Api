const express = require('express');
const cors = require('cors');
const multer = require('multer');
const FormData = require('form-data');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 5000;

const isVercel = process.env.VERCEL === '1';
const maxFileSize = isVercel ? 4 * 1024 * 1024 : 200 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxFileSize }
});

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const CATBOX_API = 'https://catbox.moe/user/api.php';
const LITTERBOX_API = 'https://litterbox.catbox.moe/resources/internals/api.php';

app.get('/', (req, res) => {
  res.json({
    name: 'Catbox.moe API',
    version: '1.0.0',
    description: 'API wrapper for Catbox.moe file hosting service',
    endpoints: {
      upload: {
        method: 'POST',
        path: '/api/upload',
        description: 'Upload a file (max 200MB)',
        body: 'multipart/form-data with "file" field',
        optional: 'userhash (for account uploads)'
      },
      urlUpload: {
        method: 'POST',
        path: '/api/upload/url',
        description: 'Upload a file from URL',
        body: { url: 'string', userhash: 'string (optional)' }
      },
      delete: {
        method: 'POST',
        path: '/api/delete',
        description: 'Delete files from your account',
        body: { userhash: 'string (required)', files: 'array of filenames' }
      },
      litterbox: {
        method: 'POST',
        path: '/api/litterbox',
        description: 'Upload temporary file (1h, 12h, 24h, or 72h)',
        body: 'multipart/form-data with "file" field',
        optional: 'time (1h, 12h, 24h, 72h - default: 1h)'
      }
    },
    limits: {
      maxFileSize: isVercel ? '4MB (Vercel limit)' : '200MB',
      litterboxExpiry: ['1h', '12h', '24h', '72h']
    },
    note: isVercel ? 'Running on Vercel with 4MB file limit. For larger files, use URL upload or self-host.' : null
  });
});

app.post('/api/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No file provided'
      });
    }

    const formData = new FormData();
    formData.append('reqtype', 'fileupload');
    
    if (req.body.userhash) {
      formData.append('userhash', req.body.userhash);
    }
    
    formData.append('fileToUpload', req.file.buffer, {
      filename: req.file.originalname,
      contentType: req.file.mimetype
    });

    const response = await axios.post(CATBOX_API, formData, {
      headers: formData.getHeaders(),
      maxContentLength: Infinity,
      maxBodyLength: Infinity
    });

    res.json({
      success: true,
      url: response.data,
      filename: req.file.originalname,
      size: req.file.size
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.response?.data || error.message
    });
  }
});

app.post('/api/upload/url', async (req, res) => {
  try {
    const { url, userhash } = req.body;

    if (!url) {
      return res.status(400).json({
        success: false,
        error: 'URL is required'
      });
    }

    const formData = new FormData();
    formData.append('reqtype', 'urlupload');
    formData.append('url', url);
    
    if (userhash) {
      formData.append('userhash', userhash);
    }

    const response = await axios.post(CATBOX_API, formData, {
      headers: formData.getHeaders()
    });

    res.json({
      success: true,
      url: response.data,
      sourceUrl: url
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.response?.data || error.message
    });
  }
});

app.post('/api/delete', async (req, res) => {
  try {
    const { userhash, files } = req.body;

    if (!userhash) {
      return res.status(400).json({
        success: false,
        error: 'userhash is required'
      });
    }

    if (!files || !Array.isArray(files) || files.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'files array is required'
      });
    }

    const fileList = files.join(' ');

    const formData = new FormData();
    formData.append('reqtype', 'deletefiles');
    formData.append('userhash', userhash);
    formData.append('files', fileList);

    const response = await axios.post(CATBOX_API, formData, {
      headers: formData.getHeaders()
    });

    res.json({
      success: true,
      message: response.data || 'Files deleted successfully',
      deletedFiles: files
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.response?.data || error.message
    });
  }
});

app.post('/api/litterbox', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No file provided'
      });
    }

    const validTimes = ['1h', '12h', '24h', '72h'];
    const time = validTimes.includes(req.body.time) ? req.body.time : '1h';

    const formData = new FormData();
    formData.append('reqtype', 'fileupload');
    formData.append('time', time);
    formData.append('fileToUpload', req.file.buffer, {
      filename: req.file.originalname,
      contentType: req.file.mimetype
    });

    const response = await axios.post(LITTERBOX_API, formData, {
      headers: formData.getHeaders(),
      maxContentLength: Infinity,
      maxBodyLength: Infinity
    });

    res.json({
      success: true,
      url: response.data,
      filename: req.file.originalname,
      size: req.file.size,
      expiresIn: time
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.response?.data || error.message
    });
  }
});

app.get('/api/info', (req, res) => {
  res.json({
    service: 'Catbox.moe',
    website: 'https://catbox.moe',
    maxFileSize: '200MB',
    features: [
      'Permanent file hosting (with account)',
      'Anonymous uploads supported',
      'URL upload support',
      'Temporary file hosting via Litterbox'
    ],
    litterbox: {
      service: 'Litterbox',
      website: 'https://litterbox.catbox.moe',
      description: 'Temporary file storage',
      expiryOptions: ['1h', '12h', '24h', '72h']
    }
  });
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Catbox API server running on port ${PORT}`);
  });
}

module.exports = app;
