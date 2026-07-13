// AuraAR Studio - Application Engine

// Save original getUserMedia
const originalGetUserMedia = navigator.mediaDevices ? navigator.mediaDevices.getUserMedia : null;

// Emulator State
let emulatorState = {
  activeTargetIndex: 0,
  wobble: true,
  wobbleSpeed: 1.0,
  videoURL: null,
  stopEmulation: null
};

// Global State
let activeMarkers = [];
let currentCapturedImage = null; // Original captured raw image
let currentFacingMode = 'environment';
let currentMode = 'ar';

let webcamStream = null;
let currentMindBlobUrl = null;

// Default Filter Settings
const filterSettings = {
  contrast: 1.0,
  brightness: 0,
  sharpen: false,
  binarize: false,
  grayscale: false
};

// Edit Modes State
let editMode = 'none'; // 'none', 'crop', 'warp'
let activeHandleIndex = -1;

// Perspective points (Top-Left, Top-Right, Bottom-Right, Bottom-Left)
let warpPoints = [
  { x: 40, y: 40 },
  { x: 344, y: 40 },
  { x: 344, y: 344 },
  { x: 40, y: 344 }
];

// Crop perspective points (Top-Left, Top-Right, Bottom-Right, Bottom-Left)
let cropPoints = [];

// Default 3D Object Config
const objectConfig = {
  type: 'box',
  color: '#00f0ff',
  scale: 0.5,
  animation: 'spin',
  textText: 'AuraAR'
};

// DOM Elements
const appContainer = document.getElementById('appContainer');
const workspaceMain = document.getElementById('workspaceMain');
const arOverlayView = document.getElementById('arOverlayView');
const arSceneContainer = document.getElementById('arSceneContainer');

// Buttons
const btnStartCamera = document.getElementById('btnStartCamera');
const btnCapture = document.getElementById('btnCapture');
const btnUploadTrigger = document.getElementById('btnUploadTrigger');
const fileInput = document.getElementById('fileInput');
const btnCompileTarget = document.getElementById('btnCompileTarget');
const btnModeEditor = document.getElementById('btnModeEditor');
const btnModeAR = document.getElementById('btnModeAR');
const btnStopAR = document.getElementById('btnStopAR');
const btnDrawerOpen = document.getElementById('btnDrawerOpen');
const btnDrawerClose = document.getElementById('btnDrawerClose');

// Canvas & Media
const webcamVideo = document.getElementById('webcamVideo');
const editorCanvas = document.getElementById('editorCanvas');
const editorPlaceholder = document.getElementById('editorPlaceholder');
const canvasContainer = document.getElementById('canvasContainer');

// Sliders and Selects
const sliderContrast = document.getElementById('sliderContrast');
const valContrast = document.getElementById('valContrast');
const sliderBrightness = document.getElementById('sliderBrightness');
const valBrightness = document.getElementById('valBrightness');
const btnSharpen = document.getElementById('btnSharpen');
const btnBinarize = document.getElementById('btnBinarize');
const toggleGrayscale = document.getElementById('toggleGrayscale');
const btnResetFilters = document.getElementById('btnResetFilters');

const selectObjectType = document.getElementById('selectObjectType');
const groupTextContent = document.getElementById('groupTextContent');
const inputTextContent = document.getElementById('inputTextContent');
const groupColor = document.getElementById('groupColor');
const colorPicker = document.getElementById('colorPicker');
const colorHexText = document.getElementById('colorHexText');
const selectAnimation = document.getElementById('selectAnimation');
const sliderObjectScale = document.getElementById('sliderObjectScale');
const valObjectScale = document.getElementById('valObjectScale');

// HUD & Drawer
const arLoadingScreen = document.getElementById('arLoadingScreen');
const arLoadingText = document.getElementById('arLoadingText');
const arLoadingProgressBar = document.getElementById('arLoadingProgressBar');
const arLoadingProgressText = document.getElementById('arLoadingProgressText');
const hudMarkerStatus = document.getElementById('hudMarkerStatus');
const hudActiveTitle = document.getElementById('hudActiveTitle');
const hudActiveDesc = document.getElementById('hudActiveDesc');
const referenceDrawer = document.getElementById('referenceDrawer');
const drawerTargetsGrid = document.getElementById('drawerTargetsGrid');
const targetsList = document.getElementById('targetsList');
const libraryEmptyState = document.getElementById('libraryEmptyState');
const lblMarkerCount = document.getElementById('lblMarkerCount');
const flashMessage = document.getElementById('flashMessage');

// Status Dots
const cameraStatus = document.getElementById('cameraStatus');
const cameraStatusText = document.getElementById('cameraStatusText');

// Emulator DOM Elements
const selectCameraInput = document.getElementById('selectCameraInput');
const emulatorPanel = document.getElementById('emulatorPanel');
const emuSelectTarget = document.getElementById('emuSelectTarget');
const emuGroupTarget = document.getElementById('emuGroupTarget');
const emuGroupVideo = document.getElementById('emuGroupVideo');
const emuVideoFile = document.getElementById('emuVideoFile');
const emuToggleWobble = document.getElementById('emuToggleWobble');
const emuSliderSpeed = document.getElementById('emuSliderSpeed');
const emuValSpeed = document.getElementById('emuValSpeed');

// Sounds (Synthesized via Web Audio API)
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playSound(type) {
  try {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    if (type === 'shutter') {
      // Camera shutter white noise click
      const bufferSize = audioCtx.sampleRate * 0.1;
      const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = audioCtx.createBufferSource();
      noise.buffer = buffer;
      const noiseFilter = audioCtx.createBiquadFilter();
      noiseFilter.type = 'highpass';
      noiseFilter.frequency.value = 1000;
      
      noise.connect(noiseFilter);
      noiseFilter.connect(gain);
      gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.08);
      noise.start();
    } else if (type === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.2);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.2);
    } else if (type === 'click') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(600, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.05);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.05);
    }
  } catch (e) {
    console.warn("Audio Context error:", e);
  }
}

// ----------------------------------------------------
// 1. Camera Capture Logic
// ----------------------------------------------------

const btnSwitchCamera = document.getElementById('btnSwitchCamera');
if (btnSwitchCamera) {
  btnSwitchCamera.addEventListener('click', switchCamera);
}

async function switchCamera() {
  playSound('click');
  currentFacingMode = currentFacingMode === 'environment' ? 'user' : 'environment';
  if (webcamStream) {
    stopCamera();
    await startCamera();
  }
}

async function startCamera() {
  if (!navigator.mediaDevices) {
    alert("Camera API blocked: Unsecured HTTP origin detected. Please connect via HTTPS (https://localhost:3001 or https://<ip>:3001)!");
    return;
  }
  playSound('click');
  try {
    const constraints = {
      video: {
        width: { ideal: 4096 }, // REMOVE RESOLUTION LIMIT (request maximum resolution)
        height: { ideal: 2160 },
        facingMode: currentFacingMode
      },
      audio: false
    };

    webcamStream = await navigator.mediaDevices.getUserMedia(constraints);
    webcamVideo.srcObject = webcamStream;
    
    // UI Update
    btnStartCamera.style.display = 'none';
    btnCapture.style.display = 'inline-flex';
    if (btnSwitchCamera) btnSwitchCamera.style.display = 'inline-flex';
    cameraStatus.classList.add('active');
    cameraStatusText.textContent = "Camera Streaming";
    showFlash("Camera stream initialized!");
  } catch (err) {
    console.error("Camera access error:", err);
    alert("Unable to access camera. Please check permissions or upload an image instead.");
    cameraStatus.classList.remove('active');
    cameraStatus.classList.add('warning');
    cameraStatusText.textContent = "Camera Error";
  }
}

function stopCamera() {
  if (webcamStream) {
    webcamStream.getTracks().forEach(track => track.stop());
    webcamStream = null;
  }
  webcamVideo.srcObject = null;
  btnStartCamera.style.display = 'inline-flex';
  btnCapture.style.display = 'none';
  if (btnSwitchCamera) btnSwitchCamera.style.display = 'none';
  cameraStatus.classList.remove('active');
  cameraStatusText.textContent = "Camera Inactive";
}

function captureFrame() {
  if (!webcamStream) return;
  playSound('shutter');
  
  const videoW = webcamVideo.videoWidth;
  const videoH = webcamVideo.videoHeight;
  
  // Create an offscreen canvas to extract the focused square
  const captureCanvas = document.createElement('canvas');
  const size = Math.min(videoW, videoH);
  
  // Crop 70% of the centered square (matching the UI focus square)
  const cropSize = size * 0.7;
  const sx = (videoW - cropSize) / 2;
  const sy = (videoH - cropSize) / 2;
  
  // Preserve full native video crop size resolution (NO LIMIT!)
  captureCanvas.width = Math.round(cropSize);
  captureCanvas.height = Math.round(cropSize);
  
  const ctx = captureCanvas.getContext('2d');
  
  // Draw raw camera feed at native resolution
  ctx.drawImage(webcamVideo, sx, sy, cropSize, cropSize, 0, 0, cropSize, cropSize);
  
  // Save raw image
  currentCapturedImage = captureCanvas.toDataURL('image/png');
  
  // Stop webcam to conserve resources
  stopCamera();
  
  // Load into editor
  loadEditorImage(currentCapturedImage);
}

function loadEditorImage(dataURL) {
  const img = new Image();
  img.src = dataURL;
  img.onload = () => {
    // Show canvas & hide placeholder
    editorPlaceholder.style.display = 'none';
    editorCanvas.style.display = 'block';
    
    // Show edit tools, hide action bar
    document.getElementById('editToolsBar').style.display = 'grid';
    document.getElementById('editActionsBar').style.display = 'none';
    editMode = 'none';
    
    // Draw raw image to display canvas
    editorCanvas.width = 384;
    editorCanvas.height = 384;
    const ctx = editorCanvas.getContext('2d');
    ctx.drawImage(img, 0, 0, 384, 384);
    
    // Apply default filters
    applyFilters();
    
    // Enable Add button
    btnCompileTarget.disabled = false;
  };
}

// File Upload Handler
btnUploadTrigger.addEventListener('click', () => {
  playSound('click');
  fileInput.click();
});

fileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  
  const reader = new FileReader();
  reader.onload = (event) => {
    const img = new Image();
    img.src = event.target.result;
    img.onload = () => {
      const squareCanvas = document.createElement('canvas');
      const minDim = Math.min(img.width, img.height);
      squareCanvas.width = 384;
      squareCanvas.height = 384;
      
      const ctx = squareCanvas.getContext('2d');
      // Draw centered crop
      const sx = (img.width - minDim) / 2;
      const sy = (img.height - minDim) / 2;
      ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, 384, 384);
      
      currentCapturedImage = squareCanvas.toDataURL('image/png');
      loadEditorImage(currentCapturedImage);
      stopCamera();
    };
  };
  reader.readAsDataURL(file);
});

// ----------------------------------------------------
// 2. Image Processing Filters
// ----------------------------------------------------

function applyFilters() {
  redrawEditorCanvas();
}

function redrawEditorCanvas() {
  if (!currentCapturedImage) return;
  
  const img = new Image();
  img.src = currentCapturedImage;
  img.onload = () => {
    const ctx = editorCanvas.getContext('2d');
    ctx.clearRect(0, 0, 384, 384);
    
    // Create an offscreen canvas to process filters
    const offscreen = document.createElement('canvas');
    offscreen.width = 384;
    offscreen.height = 384;
    const oCtx = offscreen.getContext('2d');
    oCtx.drawImage(img, 0, 0, 384, 384);
    
    // Apply filters
    applyFiltersToCanvas(offscreen);
    
    // Draw back
    ctx.drawImage(offscreen, 0, 0, 384, 384);
    
    // Render edit overlays on top of display canvas
    if (editMode === 'crop') {
      drawCropOverlay(ctx);
    } else if (editMode === 'warp') {
      drawWarpOverlay(ctx);
    }
  };
}

function applyFiltersToCanvas(canvas) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  
  // 1. Brightness & Contrast
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  const cVal = filterSettings.contrast;
  const factor = (259 * (cVal * 255 - 255 + 255)) / (255 * (259 - (cVal * 255 - 255)));
  const bVal = filterSettings.brightness;
  
  for (let i = 0; i < data.length; i += 4) {
    let r = factor * (data[i] - 128) + 128 + bVal;
    let g = factor * (data[i+1] - 128) + 128 + bVal;
    let b = factor * (data[i+2] - 128) + 128 + bVal;
    data[i] = Math.max(0, Math.min(255, r));
    data[i+1] = Math.max(0, Math.min(255, g));
    data[i+2] = Math.max(0, Math.min(255, b));
  }
  ctx.putImageData(imageData, 0, 0);
  
  // 2. Sharpen Filter
  if (filterSettings.sharpen) {
    convolute(canvas, [
       0, -1,  0,
      -1,  5, -1,
       0, -1,  0
    ]);
  }
  
  // 3. Grayscale
  if (filterSettings.grayscale || filterSettings.binarize) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const gray = 0.299 * d[i] + 0.587 * d[i+1] + 0.114 * d[i+2];
      d[i] = gray;
      d[i+1] = gray;
      d[i+2] = gray;
    }
    ctx.putImageData(imgData, 0, 0);
  }
  
  // 4. Binarize (Thresholding)
  if (filterSettings.binarize) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const threshold = 127;
    for (let i = 0; i < d.length; i += 4) {
      const v = (d[i] >= threshold) ? 255 : 0;
      d[i] = v;
      d[i+1] = v;
      d[i+2] = v;
    }
    ctx.putImageData(imgData, 0, 0);
  }
}

// Convolution Helper for Sharpening
function convolute(canvas, weights) {
  const ctx = canvas.getContext('2d');
  const sw = canvas.width;
  const sh = canvas.height;
  const src = ctx.getImageData(0, 0, sw, sh);
  const output = ctx.createImageData(sw, sh);
  
  const srcData = src.data;
  const dstData = output.data;
  
  const side = Math.round(Math.sqrt(weights.length));
  const halfSide = Math.floor(side / 2);
  
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const dstOff = (y * sw + x) * 4;
      let r = 0, g = 0, b = 0;
      
      for (let cy = 0; cy < side; cy++) {
        for (let cx = 0; cx < side; cx++) {
          const scy = y + cy - halfSide;
          const scx = x + cx - halfSide;
          
          if (scy >= 0 && scy < sh && scx >= 0 && scx < sw) {
            const srcOff = (scy * sw + scx) * 4;
            const wt = weights[cy * side + cx];
            r += srcData[srcOff] * wt;
            g += srcData[srcOff + 1] * wt;
            b += srcData[srcOff + 2] * wt;
          }
        }
      }
      
      dstData[dstOff] = Math.max(0, Math.min(255, r));
      dstData[dstOff + 1] = Math.max(0, Math.min(255, g));
      dstData[dstOff + 2] = Math.max(0, Math.min(255, b));
      dstData[dstOff + 3] = 255; // opaque
    }
  }
  ctx.putImageData(output, 0, 0);
}

// Sliders and buttons bindings
sliderContrast.addEventListener('input', (e) => {
  filterSettings.contrast = parseFloat(e.target.value);
  valContrast.textContent = `${filterSettings.contrast.toFixed(1)}x`;
  applyFilters();
});

sliderBrightness.addEventListener('input', (e) => {
  filterSettings.brightness = parseInt(e.target.value);
  valBrightness.textContent = filterSettings.brightness > 0 ? `+${filterSettings.brightness}` : filterSettings.brightness;
  applyFilters();
});

btnSharpen.addEventListener('click', () => {
  playSound('click');
  filterSettings.sharpen = !filterSettings.sharpen;
  btnSharpen.classList.toggle('active', filterSettings.sharpen);
  if (filterSettings.sharpen) {
    btnSharpen.style.background = 'rgba(0, 240, 255, 0.15)';
    btnSharpen.style.borderColor = 'var(--accent-blue)';
  } else {
    btnSharpen.style.background = '';
    btnSharpen.style.borderColor = '';
  }
  applyFilters();
});

btnBinarize.addEventListener('click', () => {
  playSound('click');
  filterSettings.binarize = !filterSettings.binarize;
  btnBinarize.classList.toggle('active', filterSettings.binarize);
  if (filterSettings.binarize) {
    btnBinarize.style.background = 'rgba(157, 78, 221, 0.15)';
    btnBinarize.style.borderColor = 'var(--accent-purple)';
  } else {
    btnBinarize.style.background = '';
    btnBinarize.style.borderColor = '';
  }
  applyFilters();
});

toggleGrayscale.addEventListener('change', (e) => {
  filterSettings.grayscale = e.target.checked;
  applyFilters();
});

btnResetFilters.addEventListener('click', () => {
  playSound('click');
  filterSettings.contrast = 1.0;
  filterSettings.brightness = 0;
  filterSettings.sharpen = false;
  filterSettings.binarize = false;
  filterSettings.grayscale = false;
  
  sliderContrast.value = 1.0;
  valContrast.textContent = "1.0x";
  sliderBrightness.value = 0;
  valBrightness.textContent = "0";
  toggleGrayscale.checked = false;
  
  btnSharpen.style.background = '';
  btnSharpen.style.borderColor = '';
  btnBinarize.style.background = '';
  btnBinarize.style.borderColor = '';
  
  applyFilters();
});

// ----------------------------------------------------
// 3. Object Overlay Configuration Bindings
// ----------------------------------------------------

selectObjectType.addEventListener('change', (e) => {
  objectConfig.type = e.target.value;
  if (objectConfig.type === 'text') {
    groupTextContent.style.display = 'block';
  } else {
    groupTextContent.style.display = 'none';
  }
  
  if (objectConfig.type.startsWith('model-')) {
    groupColor.style.display = 'none';
  } else {
    groupColor.style.display = 'block';
  }
});

inputTextContent.addEventListener('input', (e) => {
  objectConfig.textText = e.target.value;
});

colorPicker.addEventListener('input', (e) => {
  objectConfig.color = e.target.value;
  colorHexText.textContent = objectConfig.color.toUpperCase();
});

selectAnimation.addEventListener('change', (e) => {
  objectConfig.animation = e.target.value;
});

sliderObjectScale.addEventListener('input', (e) => {
  objectConfig.scale = parseFloat(e.target.value);
  valObjectScale.textContent = `${objectConfig.scale.toFixed(1)}x`;
});

// ----------------------------------------------------
// 4. Target Compilation & Library Management
// ----------------------------------------------------

btnCompileTarget.addEventListener('click', async () => {
  playSound('click');
  btnCompileTarget.disabled = true;
  btnCompileTarget.innerHTML = `<span class="spinner" style="width: 16px; height: 16px; border-width: 2px; margin-right: 0.5rem; display: inline-block;"></span> Analyzing Features...`;
  
  // Create an image element of the tidy canvas
  const imgURL = editorCanvas.toDataURL('image/png');
  const imgElement = new Image();
  imgElement.src = imgURL;
  
  await new Promise((resolve) => {
    imgElement.onload = () => resolve();
  });
  
  try {
    // Instantiate the compiler just for this marker to extract details
    const compiler = new window.MINDAR.IMAGE.Compiler();
    
    // Compile single image
    const dataList = await compiler.compileImageTargets([imgElement], (progress) => {
      btnCompileTarget.innerHTML = `<span class="spinner" style="width: 16px; height: 16px; border-width: 2px; margin-right: 0.5rem; display: inline-block;"></span> Compiling: ${Math.round(progress)}%`;
    });
    
    const targetData = dataList[0];
    // Read features on highest scale (index 0 or imageList.length - 1)
    const scaleLevel = 0;
    const maximaPoints = targetData.matchingData[scaleLevel].maximaPoints;
    const minimaPoints = targetData.matchingData[scaleLevel].minimaPoints;
    const pointsCount = maximaPoints.length + minimaPoints.length;
    
    // Draw features onto editor canvas for feedback
    const ctx = editorCanvas.getContext('2d');
    
    // We scale points back to canvas coordinates if they were scaled down
    const scaleImg = targetData.imageList[scaleLevel];
    const scaleX = editorCanvas.width / scaleImg.width;
    const scaleY = editorCanvas.height / scaleImg.height;
    
    ctx.fillStyle = '#00f0ff';
    maximaPoints.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x * scaleX, p.y * scaleY, 3, 0, 2 * Math.PI);
      ctx.fill();
    });
    
    ctx.fillStyle = '#ff007f';
    minimaPoints.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x * scaleX, p.y * scaleY, 3, 0, 2 * Math.PI);
      ctx.fill();
    });
    
    playSound('success');
    showFlash(`Compiled successfully! ${pointsCount} anchor points found.`);
    
    // Delay adding to list slightly so they see the points glow
    setTimeout(async () => {
      // Add marker to list
      const marker = {
        id: Date.now(),
        name: `Marker #${activeMarkers.length + 1}`,
        originalImage: currentCapturedImage,
        compiledImage: imgURL,
        imgElement: imgElement,
        keypointCount: pointsCount,
        objectConfig: { ...objectConfig }
      };
      
      activeMarkers.push(marker);
      updateMarkersLibraryUI();
      
      // Save and persist to Express / LocalStorage
      await saveMarkerToBackend(marker);
      
      // Reset editor for next
      resetEditor();
    }, 1800);
    
  } catch (err) {
    console.error("Compilation error:", err);
    alert("Compilation failed. Ensure your image has rich texture and contrast.");
    btnCompileTarget.disabled = false;
    btnCompileTarget.textContent = "Compile & Add to Active Markers";
  }
});

function resetEditor() {
  currentCapturedImage = null;
  editorPlaceholder.style.display = 'flex';
  editorCanvas.style.display = 'none';
  btnCompileTarget.disabled = true;
  btnCompileTarget.textContent = "Compile & Add to Active Markers";
  fileInput.value = '';
  document.getElementById('editToolsBar').style.display = 'none';
  document.getElementById('editActionsBar').style.display = 'none';
  editMode = 'none';
}

function getStabilityRating(count) {
  if (count > 75) return { text: 'Excellent', class: 'score-excellent' };
  if (count > 35) return { text: 'Good', class: 'score-good' };
  return { text: 'Weak', class: 'score-poor' };
}

function updateMarkersLibraryUI() {
  // Update count labels
  lblMarkerCount.textContent = `${activeMarkers.length} Marker${activeMarkers.length === 1 ? '' : 's'}`;
  
  if (activeMarkers.length === 0) {
    libraryEmptyState.style.display = 'flex';
    targetsList.style.display = 'none';
    btnModeAR.disabled = true;
    return;
  }
  
  libraryEmptyState.style.display = 'none';
  targetsList.style.display = 'grid';
  btnModeAR.disabled = false;
  
  // Rebuild Grid
  targetsList.innerHTML = '';
  activeMarkers.forEach((marker, index) => {
    const rating = getStabilityRating(marker.keypointCount);
    
    let overlayDesc = "";
    if (marker.objectConfig.type === 'text') {
      overlayDesc = `Text: "${marker.objectConfig.textText}"`;
    } else if (marker.objectConfig.type.startsWith('model-')) {
      overlayDesc = marker.objectConfig.type === 'model-dino' ? 'Duck GLTF' : 'Avocado GLTF';
    } else {
      overlayDesc = `${marker.objectConfig.type.toUpperCase()} (${marker.objectConfig.color})`;
    }
    
    const card = document.createElement('div');
    card.className = 'target-card';
    card.innerHTML = `
      <div class="target-thumbnail-box">
        <img class="target-thumbnail" src="${marker.compiledImage}">
        <span class="target-badge">ID: ${index}</span>
      </div>
      <div class="target-info">
        <div class="target-header">
          <span class="target-name">${marker.name}</span>
          <span class="target-score ${rating.class}">${rating.text} (${marker.keypointCount} pts)</span>
        </div>
        <div class="target-details">
          <span><strong>Overlay:</strong> ${overlayDesc}</span>
          <span><strong>Motion:</strong> ${marker.objectConfig.animation.toUpperCase()}</span>
          <span><strong>Scale:</strong> ${marker.objectConfig.scale}x</span>
        </div>
      </div>
      <div class="target-actions">
        <button class="btn-danger" onclick="deleteMarker(${marker.id})">Delete</button>
      </div>
    `;
    targetsList.appendChild(card);
  });
  
  // Rebuild Reference sheet drawer
  drawerTargetsGrid.innerHTML = '';
  activeMarkers.forEach((marker, index) => {
    const item = document.createElement('div');
    item.className = 'drawer-target-item';
    item.innerHTML = `
      <div class="drawer-target-image-box">
        <img class="drawer-target-image" src="${marker.compiledImage}">
      </div>
      <span style="font-weight:700; font-size:0.9rem;">${marker.name} (Index ${index})</span>
      <span style="font-size:0.75rem; color:var(--text-secondary);">Overlay: ${marker.objectConfig.type}</span>
    `;
    drawerTargetsGrid.appendChild(item);
  });
}

async function saveMarkerToBackend(marker) {
  // 1. Save to LocalStorage first (local offline backup)
  try {
    const serializable = activeMarkers.map(({ imgElement, ...m }) => m);
    localStorage.setItem('auraar_markers', JSON.stringify(serializable));
  } catch (err) {
    console.error("LocalStorage write error:", err);
  }

  // 2. Try saving to Express Server
  try {
    const { imgElement, ...serializableMarker } = marker;
    const response = await fetch('/api/markers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(serializableMarker)
    });
    if (!response.ok) throw new Error('Express error');
    showFlash("Marker saved (Cloud & Local).");
  } catch (err) {
    console.warn("Express save failed, using local offline storage:", err.message);
    showFlash("Marker saved (Local Offline).");
  }
}

async function deleteMarkerFromBackend(id) {
  // 1. Save updated array to LocalStorage
  try {
    const serializable = activeMarkers.map(({ imgElement, ...m }) => m);
    localStorage.setItem('auraar_markers', JSON.stringify(serializable));
  } catch (err) {
    console.error("LocalStorage write error:", err);
  }

  // 2. Try deleting on Express Server
  try {
    const response = await fetch(`/api/markers/${id}`, {
      method: 'DELETE'
    });
    if (!response.ok) throw new Error('Express error');
    
    // Sync renamed sequences to Express Server
    for (const m of activeMarkers) {
      const { imgElement, ...serializableMarker } = m;
      await fetch('/api/markers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(serializableMarker)
      });
    }
  } catch (err) {
    console.warn("Express delete failed, local changes synced offline:", err.message);
  }
}

async function loadSavedMarkers() {
  let markers = [];
  
  // 1. Try loading from Express Server first
  try {
    const response = await fetch('/api/markers');
    if (!response.ok) throw new Error('Express server offline');
    markers = await response.json();
  } catch (err) {
    console.info("Express server offline, loading local markers from browser storage...");
    // 2. Fallback to LocalStorage
    try {
      const localData = localStorage.getItem('auraar_markers');
      if (localData) {
        markers = JSON.parse(localData);
      }
    } catch (localErr) {
      console.error("Error reading from LocalStorage:", localErr);
    }
  }

  // 3. Load into activeMarkers
  activeMarkers = [];
  for (const m of markers) {
    const imgElement = new Image();
    imgElement.src = m.compiledImage;
    await new Promise((resolve) => {
      imgElement.onload = () => resolve();
      imgElement.onerror = () => resolve();
    });
    activeMarkers.push({
      ...m,
      imgElement
    });
  }
  updateMarkersLibraryUI();
}

window.deleteMarker = async function(id) {
  playSound('click');
  activeMarkers = activeMarkers.filter(m => m.id !== id);
  // Rename remaining markers sequentially
  activeMarkers.forEach((m, idx) => {
    m.name = `Marker #${idx + 1}`;
  });
  updateMarkersLibraryUI();
  showFlash("Marker removed.");
  
  await deleteMarkerFromBackend(id);
};

function showFlash(message) {
  flashMessage.textContent = message;
  flashMessage.style.display = 'block';
  setTimeout(() => {
    flashMessage.style.display = 'none';
  }, 3000);
}

function switchMode(mode) {
  currentMode = mode;
  document.body.className = mode === 'ar' ? 'mode-ar' : 'mode-editor';
  
  const btnAR = document.getElementById('btnModeAR');
  const btnEditor = document.getElementById('btnModeEditor');
  
  if (mode === 'ar') {
    btnAR.classList.add('active');
    btnEditor.classList.remove('active');
    stopCamera();
    
    // Automatically launch AR Engine if we have markers
    if (activeMarkers.length > 0) {
      launchAREngine();
    }
  } else if (mode === 'creation') {
    btnAR.classList.remove('active');
    btnEditor.classList.add('active');
    stopAREngine();
    
    // Automatically open camera in editor mode
    startCamera();
  }
}

// ----------------------------------------------------
// WebAR Camera Emulation Stream Generator
// ----------------------------------------------------

function startMarkerEmulationStream(getTargetIndex, getWobble, getWobbleSpeed) {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");
  
  let isRunning = true;
  let angle = 0;
  
  function drawFrame() {
    if (!isRunning) return;
    
    // Draw background (dark charcoal)
    ctx.fillStyle = "#121226";
    ctx.fillRect(0, 0, 640, 480);
    
    // Draw camera static/grain
    ctx.fillStyle = "rgba(255, 255, 255, 0.02)";
    for (let i = 0; i < 20; i++) {
      ctx.fillRect(Math.random() * 640, Math.random() * 480, 2, 2);
    }
    
    const targetIdx = getTargetIndex();
    if (activeMarkers[targetIdx]) {
      const marker = activeMarkers[targetIdx];
      const img = marker.imgElement;
      
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.save();
        
        let tx = 320;
        let ty = 240;
        let scale = 0.65;
        let rotation = 0;
        
        if (getWobble()) {
          const speed = getWobbleSpeed();
          angle += 0.015 * speed;
          tx += Math.sin(angle * 1.3) * 45;
          ty += Math.cos(angle * 0.9) * 35;
          scale += Math.sin(angle * 0.6) * 0.08;
          rotation = Math.sin(angle * 0.4) * 0.12; // in radians
        }
        
        ctx.translate(tx, ty);
        ctx.rotate(rotation);
        ctx.scale(scale, scale);
        
        // Draw white board behind marker
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(-150, -150, 300, 300);
        ctx.strokeStyle = "rgba(0,0,0,0.1)";
        ctx.lineWidth = 4;
        ctx.strokeRect(-150, -150, 300, 300);
        
        // Draw target image
        ctx.drawImage(img, -140, -140, 280, 280);
        
        // Draw some mock keypoints around the target (adds premium styling)
        ctx.fillStyle = "rgba(0, 240, 255, 0.6)";
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.arc(-100 + Math.sin(angle + i) * 20, -100 + Math.cos(angle + i) * 20, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        
        ctx.restore();
      }
    } else {
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 16px var(--font-sans)";
      ctx.textAlign = "center";
      ctx.fillText("No Active Marker Selected", 320, 240);
    }
    
    requestAnimationFrame(drawFrame);
  }
  
  drawFrame();
  
  const stream = canvas.captureStream ? canvas.captureStream(30) : canvas.mozCaptureStream(30);
  return {
    stream,
    stop: () => {
      isRunning = false;
    }
  };
}

// ----------------------------------------------------
// 5. WebAR Scene Initialization & Orchestration
// ----------------------------------------------------

async function launchAREngine() {
  if (activeMarkers.length === 0) return;
  playSound('click');
  
  // Stop editor camera if open
  stopCamera();
  
  const inputType = selectCameraInput.value;
  
  if (inputType !== 'webcam') {
    // Show emulator controls panel
    emulatorPanel.style.display = 'block';
    
    // Show/hide sub-controls
    if (inputType === 'emulate-marker') {
      emuGroupTarget.style.display = 'block';
      emuGroupVideo.style.display = 'none';
    } else {
      emuGroupTarget.style.display = 'none';
      emuGroupVideo.style.display = 'block';
    }
    
    // Populate select target dropdown with current active markers
    emuSelectTarget.innerHTML = '';
    activeMarkers.forEach((m, idx) => {
      const opt = document.createElement('option');
      opt.value = idx;
      opt.textContent = m.name;
      emuSelectTarget.appendChild(opt);
    });
    // Set to first target
    emulatorState.activeTargetIndex = 0;
    emuSelectTarget.value = 0;
    
    // Override navigator.mediaDevices.getUserMedia
    navigator.mediaDevices.getUserMedia = (constraints) => {
      return new Promise((resolve, reject) => {
        if (selectCameraInput.value === 'emulate-marker') {
          const emu = startMarkerEmulationStream(
            () => emulatorState.activeTargetIndex,
            () => emulatorState.wobble,
            () => emulatorState.wobbleSpeed
          );
          emulatorState.stopEmulation = emu.stop;
          resolve(emu.stream);
        } else if (selectCameraInput.value === 'emulate-video') {
          if (!emulatorState.videoURL) {
            // Create fallback canvas stream with warning
            const canvas = document.createElement("canvas");
            canvas.width = 640;
            canvas.height = 480;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#121226";
            ctx.fillRect(0, 0, 640, 480);
            ctx.fillStyle = "#ff007f";
            ctx.font = "bold 14px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("Please upload a video file in the emulator panel.", 320, 240);
            
            const stream = canvas.captureStream ? canvas.captureStream(30) : canvas.mozCaptureStream(30);
            resolve(stream);
            return;
          }
          
          const video = document.createElement("video");
          video.src = emulatorState.videoURL;
          video.autoplay = true;
          video.loop = true;
          video.muted = true;
          video.playsInline = true;
          video.crossOrigin = "anonymous";
          
          video.oncanplay = () => {
            video.play().then(() => {
              const stream = video.captureStream ? video.captureStream(30) : video.mozCaptureStream(30);
              resolve(stream);
            }).catch(reject);
          };
          video.onerror = () => {
            reject(new Error("Failed to start uploaded mock video."));
          };
        }
      });
    };
  } else {
    // Normal webcam, hide emulator controls
    emulatorPanel.style.display = 'none';
  }
  
  // Open AR Viewport overlay
  arOverlayView.style.display = 'block';
  arLoadingScreen.style.display = 'flex';
  arLoadingScreen.style.opacity = 1;
  arLoadingText.textContent = "Compiling AR Targets...";
  arLoadingProgressBar.style.width = '0%';
  arLoadingProgressText.textContent = "0% Complete";
  
  hudMarkerStatus.textContent = `Active Targets: ${activeMarkers.length}`;
  hudActiveTitle.textContent = "Loading AR Camera...";
  hudActiveDesc.textContent = "Accessing device cameras. Please grant permissions if prompted.";
  
  try {
    const MAX_COPIES_PER_MARKER = 3;
    
    // 1. Compile all markers, duplicating them to allow multiple-copy tracking
    const compiler = new window.MINDAR.IMAGE.Compiler();
    const images = [];
    activeMarkers.forEach(m => {
      for (let i = 0; i < MAX_COPIES_PER_MARKER; i++) {
        images.push(m.imgElement);
      }
    });
    
    await compiler.compileImageTargets(images, (progress) => {
      arLoadingProgressBar.style.width = `${progress}%`;
      arLoadingProgressText.textContent = `${Math.round(progress)}% Complete`;
      arLoadingText.textContent = progress < 100 ? "Compiling AR Targets..." : "Generating Matrix Descriptors...";
    });
    
    const buffer = await compiler.exportData();
    
    // Create blob URL
    if (currentMindBlobUrl) URL.revokeObjectURL(currentMindBlobUrl);
    const blob = new Blob([buffer], { type: 'application/octet-stream' });
    currentMindBlobUrl = URL.createObjectURL(blob);
    
    // 2. Clear old A-Frame scene container
    arSceneContainer.innerHTML = '';
    
    const totalTrackLimit = activeMarkers.length * MAX_COPIES_PER_MARKER;
    
    // 3. Inject new A-Frame Scene
    const sceneHTML = `
      <a-scene 
        embedded 
        mindar-image="imageTargetSrc: ${currentMindBlobUrl}; autoStart: true; maxTrack: ${totalTrackLimit}; uiLoading: no; uiError: no; uiScanning: no;" 
        color-space="sRGB" 
        renderer="colorManagement: true, physicallyCorrectLights: true" 
        vr-mode-ui="enabled: false" 
        device-orientation-permission-ui="enabled: false"
        style="width: 100%; height: 100%;">
        
        <a-assets>
          <a-asset-item id="duckModel" src="https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models/master/2.0/Duck/glTF-Binary/Duck.glb"></a-asset-item>
          <a-asset-item id="avocadoModel" src="https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models/master/2.0/Avocado/glTF-Binary/Avocado.glb"></a-asset-item>
        </a-assets>
        
        <a-camera position="0 0 0" look-controls="enabled: false"></a-camera>
        
        ${activeMarkers.map((marker, markerIndex) => {
          let entityTemplates = '';
          for (let i = 0; i < MAX_COPIES_PER_MARKER; i++) {
            const targetIndex = markerIndex * MAX_COPIES_PER_MARKER + i;
            entityTemplates += `
              <a-entity mindar-image-target="targetIndex: ${targetIndex}" id="target-anchor-${markerIndex}-${i}"></a-entity>
            `;
          }
          return entityTemplates;
        }).join('')}
        
      </a-scene>
    `;
    
    arSceneContainer.innerHTML = sceneHTML;
    
    // Spawn helper to instantiate overlay on demand
    function spawnOverlay(anchorEl, marker) {
      if (anchorEl.children.length === 0) {
        anchorEl.innerHTML = buildObjectHTML(marker);
      }
    }
    
    // Destroy helper to clean up overlay instantly
    function destroyOverlay(anchorEl) {
      if (anchorEl.children.length > 0) {
        anchorEl.innerHTML = '';
      }
    }
    
    // Start deduplication and dynamic spawning tick loop
    let lastLogTime = 0;
    const anchorStates = {};
    
    function tickDeduplicate() {
      if (arOverlayView.style.display !== 'block') return;
      
      const loggedTargets = [];
      const now = Date.now();
      
      for (let markerIndex = 0; markerIndex < activeMarkers.length; markerIndex++) {
        const marker = activeMarkers[markerIndex];
        const candidates = [];
        
        // 1. Gather all visible anchors and update their movement states
        for (let i = 0; i < MAX_COPIES_PER_MARKER; i++) {
          const anchorId = `target-anchor-${markerIndex}-${i}`;
          const anchorEl = document.getElementById(anchorId);
          if (!anchorEl || !anchorEl.object3D) continue;
          
          if (anchorEl.object3D.visible) {
            // Force matrix update and extract translation directly from world matrix
            anchorEl.object3D.updateMatrixWorld(true);
            const position = new window.THREE.Vector3();
            position.setFromMatrixPosition(anchorEl.object3D.matrixWorld);
            
            // Check and update state
            if (!anchorStates[anchorId]) {
              anchorStates[anchorId] = {
                lastPos: position.clone(),
                lastChangedTime: now
              };
            } else {
              const movement = position.distanceTo(anchorStates[anchorId].lastPos);
              if (movement > 0.0001) {
                anchorStates[anchorId].lastPos.copy(position);
                anchorStates[anchorId].lastChangedTime = now;
              }
            }
            
            candidates.push({
              id: anchorId,
              el: anchorEl,
              position: position,
              lastChangedTime: anchorStates[anchorId].lastChangedTime,
              copyIndex: i
            });
          } else {
            // Clean up state and destroy overlay when target lost
            delete anchorStates[anchorId];
            destroyOverlay(anchorEl);
          }
        }
        
        // 2. Filter candidates to remove duplicates and stale ghosts
        if (candidates.length > 1) {
          // Sort candidates by freshness (most recently updated first)
          candidates.sort((a, b) => b.lastChangedTime - a.lastChangedTime);
          
          const kept = [];
          
          for (const cand of candidates) {
            let shouldKeep = true;
            
            for (const other of kept) {
              const distance = cand.position.distanceTo(other.position);
              
              // Same physical copy check (close in space)
              if (distance < 0.25) {
                shouldKeep = false;
                break;
              }
              
              // Motion ghost check (different in space, but cand is stale compared to other)
              const candAge = now - cand.lastChangedTime;
              const otherAge = now - other.lastChangedTime;
              if (candAge > 200 && otherAge < 200) {
                shouldKeep = false;
                break;
              }
            }
            
            if (shouldKeep) {
              kept.push(cand);
              spawnOverlay(cand.el, marker);
              
              loggedTargets.push({
                markerName: marker.name,
                copyIndex: cand.copyIndex,
                position: {
                  x: parseFloat(cand.position.x.toFixed(3)),
                  y: parseFloat(cand.position.y.toFixed(3)),
                  z: parseFloat(cand.position.z.toFixed(3))
                }
              });
            } else {
              destroyOverlay(cand.el);
            }
          }
        } else if (candidates.length === 1) {
          const cand = candidates[0];
          spawnOverlay(cand.el, marker);
          loggedTargets.push({
            markerName: marker.name,
            copyIndex: cand.copyIndex,
            position: {
              x: parseFloat(cand.position.x.toFixed(3)),
              y: parseFloat(cand.position.y.toFixed(3)),
              z: parseFloat(cand.position.z.toFixed(3))
            }
          });
        }
      }
      
      // Throttle logging to once per second to prevent developer console lag
      if (now - lastLogTime > 1000 && loggedTargets.length > 0) {
        console.log("AuraAR Tracking Stats:", loggedTargets);
        lastLogTime = now;
      }
      
      requestAnimationFrame(tickDeduplicate);
    }
    requestAnimationFrame(tickDeduplicate);
    
    // 4. Bind event listeners for target detection and status
    const sceneEl = arSceneContainer.querySelector('a-scene');
    
    sceneEl.addEventListener('arReady', () => {
      // Hide loading screen
      arLoadingScreen.style.opacity = 0;
      setTimeout(() => {
        arLoadingScreen.style.display = 'none';
      }, 500);
      
      hudActiveTitle.textContent = "System Tracking";
      hudActiveDesc.textContent = `Point camera at one of the ${activeMarkers.length} custom markers (supports multiple instances).`;
      playSound('success');
    });
    
    sceneEl.addEventListener('arError', (err) => {
      console.error("MindAR scene error:", err);
      alert("AR engine failed to start. Webcam might be locked by another application.");
      stopAREngine();
    });
    
    // Keep track of all active visible anchors
    const activeTrackingAnchors = new Set();
    
    // Bind Target Found / Lost listeners for every duplicate anchor
    activeMarkers.forEach((marker, markerIndex) => {
      for (let i = 0; i < MAX_COPIES_PER_MARKER; i++) {
        const anchorId = `target-anchor-${markerIndex}-${i}`;
        const anchor = document.getElementById(anchorId);
        if (anchor) {
          anchor.addEventListener('targetFound', () => {
            activeTrackingAnchors.add(anchorId);
            
            // Build text listing all unique active marker names that are actually rendering
            const trackingNames = [...new Set(Array.from(activeTrackingAnchors).filter(id => {
              const el = document.getElementById(id);
              return el && el.children.length > 0;
            }).map(id => {
              const mIdx = parseInt(id.split('-')[2], 10);
              return activeMarkers[mIdx].name;
            }))];
            
            if (trackingNames.length > 0) {
              hudActiveTitle.textContent = `Tracking: ${trackingNames.join(', ')}`;
              hudActiveDesc.textContent = `Active overlays visible.`;
              hudActiveTitle.parentElement.style.borderColor = 'var(--accent-pink)';
              hudActiveTitle.parentElement.style.boxShadow = 'var(--shadow-glow-pink)';
            }
            playSound('success');
          });
          
          anchor.addEventListener('targetLost', () => {
            activeTrackingAnchors.delete(anchorId);
            
            const trackingNames = [...new Set(Array.from(activeTrackingAnchors).filter(id => {
              const el = document.getElementById(id);
              return el && el.children.length > 0;
            }).map(id => {
              const mIdx = parseInt(id.split('-')[2], 10);
              return activeMarkers[mIdx].name;
            }))];
            
            if (trackingNames.length > 0) {
              hudActiveTitle.textContent = `Tracking: ${trackingNames.join(', ')}`;
            } else {
              hudActiveTitle.textContent = "Searching...";
              hudActiveDesc.textContent = `Bring custom markers into the frame.`;
              hudActiveTitle.parentElement.style.borderColor = 'var(--accent-blue)';
              hudActiveTitle.parentElement.style.boxShadow = 'var(--shadow-glow-blue)';
            }
          });
        }
      }
    });
    
  } catch (err) {
    console.error("AR Start failed:", err);
    alert("Failed to initialize AR. Please check browser console.");
    stopAREngine();
  }
}

function stopAREngine() {
  playSound('click');
  arOverlayView.style.display = 'none';
  arSceneContainer.innerHTML = '';
  
  // Hide emulator panel
  emulatorPanel.style.display = 'none';
  
  // Stop emulation loop if running
  if (emulatorState.stopEmulation) {
    emulatorState.stopEmulation();
    emulatorState.stopEmulation = null;
  }
  
  // Restore mediaDevices
  if (navigator.mediaDevices && originalGetUserMedia) {
    navigator.mediaDevices.getUserMedia = originalGetUserMedia;
  }
  
  // Revoke URL to save memory
  if (currentMindBlobUrl) {
    URL.revokeObjectURL(currentMindBlobUrl);
    currentMindBlobUrl = null;
  }
  
  // Close drawer
  referenceDrawer.classList.remove('open');
  
  // Exiting AR mode returns user to Marker Creation
  switchMode('creation');
}

// ----------------------------------------------------
// A-Frame HTML Generator Helpers
// ----------------------------------------------------

function buildObjectHTML(marker) {
  const config = marker.objectConfig;
  const animStr = buildAnimationHTML(config);
  
  switch(config.type) {
    case 'box':
      return `<a-box color="${config.color}" scale="${config.scale} ${config.scale} ${config.scale}" position="0 0 0" material="roughness: 0.15; metalness: 0.4" ${animStr}></a-box>`;
    case 'sphere':
      return `<a-sphere color="${config.color}" scale="${config.scale} ${config.scale} ${config.scale}" position="0 0 0" material="roughness: 0.2; metalness: 0.3" ${animStr}></a-sphere>`;
    case 'cylinder':
      return `<a-cylinder color="${config.color}" scale="${config.scale} ${config.scale} ${config.scale}" position="0 0 0" radius="0.5" height="1.2" material="roughness: 0.3; metalness: 0.5" ${animStr}></a-cylinder>`;
    case 'torus':
      return `<a-torus color="${config.color}" scale="${config.scale} ${config.scale} ${config.scale}" position="0 0 0" radius="0.5" radius-tubular="0.08" material="roughness: 0.2; metalness: 0.6" ${animStr}></a-torus>`;
    case 'text':
      return `<a-text value="${config.textText}" color="${config.color}" scale="${config.scale * 2.5} ${config.scale * 2.5} ${config.scale * 2.5}" align="center" position="0 0 0" ${animStr}></a-text>`;
    case 'model-dino': // Duck glTF Model (scale ~ 1.5)
      return `<a-gltf-model src="#duckModel" scale="${config.scale * 1.5} ${config.scale * 1.5} ${config.scale * 1.5}" position="0 -0.4 0" rotation="90 0 0" ${animStr}></a-gltf-model>`;
    case 'model-helmet': // Avocado glTF Model (scale ~ 8)
      return `<a-gltf-model src="#avocadoModel" scale="${config.scale * 8} ${config.scale * 8} ${config.scale * 8}" position="0 0 0" rotation="90 0 0" ${animStr}></a-gltf-model>`;
    default:
      return `<a-box color="#ffffff" scale="0.5 0.5 0.5"></a-box>`;
  }
}

function buildAnimationHTML(config) {
  switch (config.animation) {
    case 'spin':
      return `animation="property: rotation; to: 0 360 0; loop: true; dur: 4500; easing: linear"`;
    case 'bounce':
      return `animation="property: position; from: 0 -0.15 0; to: 0 0.15 0; dir: alternate; loop: true; dur: 2200; easing: easeInOutSine"`;
    case 'float':
      return `animation="property: position; from: 0 -0.1 0; to: 0 0.1 0; dir: alternate; loop: true; dur: 3200; easing: easeInOutQuad" animation__rotation="property: rotation; to: 0 45 0; dir: alternate; loop: true; dur: 6000; easing: easeInOutQuad"`;
    case 'spin-bounce':
      return `animation="property: rotation; to: 0 360 0; loop: true; dur: 5000; easing: linear" animation__bounce="property: position; from: 0 -0.15 0; to: 0 0.15 0; dir: alternate; loop: true; dur: 2500; easing: easeInOutSine"`;
    case 'none':
    default:
      return ``;
  }
}

// ----------------------------------------------------
// UI Navigation / Drawer Bindings
// ----------------------------------------------------

btnStartCamera.addEventListener('click', startCamera);
btnCapture.addEventListener('click', captureFrame);

btnModeEditor.addEventListener('click', () => {
  switchMode('creation');
});

btnModeAR.addEventListener('click', () => {
  switchMode('ar');
});

btnStopAR.addEventListener('click', stopAREngine);

// Drawer trigger
btnDrawerOpen.addEventListener('click', () => {
  playSound('click');
  referenceDrawer.classList.add('open');
});

btnDrawerClose.addEventListener('click', () => {
  playSound('click');
  referenceDrawer.classList.remove('open');
});

// ----------------------------------------------------
// 6. Crop and Skew Warp UI Overlays & Event Handlers
// ----------------------------------------------------

function drawCropOverlay(ctx) {
  ctx.strokeStyle = 'var(--accent-blue)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cropPoints[0].x, cropPoints[0].y);
  ctx.lineTo(cropPoints[1].x, cropPoints[1].y);
  ctx.lineTo(cropPoints[2].x, cropPoints[2].y);
  ctx.lineTo(cropPoints[3].x, cropPoints[3].y);
  ctx.closePath();
  ctx.stroke();
  
  const handles = getCropHandles();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'var(--accent-blue)';
  ctx.lineWidth = 2;
  handles.forEach(h => {
    ctx.beginPath();
    ctx.arc(h.x, h.y, 8, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  });
}

function getCropHandles() {
  return cropPoints;
}

function drawWarpOverlay(ctx) {
  ctx.strokeStyle = 'var(--accent-pink)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(warpPoints[0].x, warpPoints[0].y);
  ctx.lineTo(warpPoints[1].x, warpPoints[1].y);
  ctx.lineTo(warpPoints[2].x, warpPoints[2].y);
  ctx.lineTo(warpPoints[3].x, warpPoints[3].y);
  ctx.closePath();
  ctx.stroke();
  
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'var(--accent-pink)';
  ctx.lineWidth = 2;
  warpPoints.forEach(p => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 8, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  });
}

// Drag Interactions
function getMousePos(canvas, evt) {
  const rect = canvas.getBoundingClientRect();
  const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
  const clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
  return {
    x: ((clientX - rect.left) / rect.width) * canvas.width,
    y: ((clientY - rect.top) / rect.height) * canvas.height
  };
}

function onStartDrag(evt) {
  if (editMode === 'none') return;
  evt.preventDefault();
  const pos = getMousePos(editorCanvas, evt);
  
  if (editMode === 'crop') {
    const handles = getCropHandles();
    for (let i = 0; i < handles.length; i++) {
      if (Math.hypot(pos.x - handles[i].x, pos.y - handles[i].y) < 16) {
        activeHandleIndex = i;
        return;
      }
    }
  } else if (editMode === 'warp') {
    for (let i = 0; i < warpPoints.length; i++) {
      if (Math.hypot(pos.x - warpPoints[i].x, pos.y - warpPoints[i].y) < 16) {
        activeHandleIndex = i;
        return;
      }
    }
  }
}

function onDrag(evt) {
  if (activeHandleIndex === -1) return;
  evt.preventDefault();
  const pos = getMousePos(editorCanvas, evt);
  const mx = Math.max(0, Math.min(384, pos.x));
  const my = Math.max(0, Math.min(384, pos.y));
  
  if (editMode === 'crop') {
    cropPoints[activeHandleIndex].x = mx;
    cropPoints[activeHandleIndex].y = my;
  } else if (editMode === 'warp') {
    warpPoints[activeHandleIndex].x = mx;
    warpPoints[activeHandleIndex].y = my;
  }
  
  redrawEditorCanvas();
}

function onEndDrag() {
  activeHandleIndex = -1;
}

// Register drag events
editorCanvas.addEventListener('mousedown', onStartDrag);
editorCanvas.addEventListener('mousemove', onDrag);
window.addEventListener('mouseup', onEndDrag);
editorCanvas.addEventListener('touchstart', onStartDrag, { passive: false });
editorCanvas.addEventListener('touchmove', onDrag, { passive: false });
window.addEventListener('touchend', onEndDrag);

// Edit Mode transitions
function enterEditMode(mode) {
  playSound('click');
  editMode = mode;
  document.getElementById('editToolsBar').style.display = 'none';
  document.getElementById('editActionsBar').style.display = 'grid';
  
  const w = editorCanvas.width;
  const h = editorCanvas.height;
  
  if (mode === 'crop') {
    cropPoints = [
      { x: w * 0.1, y: h * 0.1 },
      { x: w * 0.9, y: h * 0.1 },
      { x: w * 0.9, y: h * 0.9 },
      { x: w * 0.1, y: h * 0.9 }
    ];
  } else if (mode === 'warp') {
    warpPoints = [
      { x: w * 0.1, y: h * 0.1 },
      { x: w * 0.9, y: h * 0.1 },
      { x: w * 0.9, y: h * 0.9 },
      { x: w * 0.1, y: h * 0.9 }
    ];
  }
  redrawEditorCanvas();
}

function exitEditMode(applied) {
  playSound('click');
  editMode = 'none';
  document.getElementById('editToolsBar').style.display = 'grid';
  document.getElementById('editActionsBar').style.display = 'none';
  
  if (applied) {
    showFlash("Target image adjusted.");
  }
  loadEditorImage(currentCapturedImage);
}

function applyCropImage() {
  if (!currentCapturedImage) return;
  const img = new Image();
  img.src = currentCapturedImage;
  img.onload = () => {
    const scaleX = img.width / editorCanvas.width;
    const scaleY = img.height / editorCanvas.height;
    
    const S = cropPoints.map(p => ({ x: p.x * scaleX, y: p.y * scaleY }));
    
    // Calculate average width and height of selected quad in original space
    const avgW = (Math.hypot(S[1].x - S[0].x, S[1].y - S[0].y) + Math.hypot(S[2].x - S[3].x, S[2].y - S[3].y)) / 2;
    const avgH = (Math.hypot(S[3].x - S[0].x, S[3].y - S[0].y) + Math.hypot(S[2].x - S[1].x, S[2].y - S[1].y)) / 2;
    
    const destW = Math.max(20, Math.round(avgW));
    const destH = Math.max(20, Math.round(avgH));
    
    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = destW;
    cropCanvas.height = destH;
    const ctxOut = cropCanvas.getContext('2d');
    
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = img.width;
    srcCanvas.height = img.height;
    const ctxSrc = srcCanvas.getContext('2d');
    ctxSrc.drawImage(img, 0, 0, img.width, img.height);
    
    const D = [
      { x: 0, y: 0 },
      { x: destW, y: 0 },
      { x: destW, y: destH },
      { x: 0, y: destH }
    ];
    
    const h = solveHomography(D, S);
    if (!h) {
      alert("Cropping failed: Invalid quadrilateral geometry.");
      exitEditMode(false);
      return;
    }
    
    const srcData = ctxSrc.getImageData(0, 0, img.width, img.height);
    const srcPixels = srcData.data;
    const srcW = img.width;
    const srcH = img.height;
    const dstData = ctxOut.createImageData(destW, destH);
    const dstPixels = dstData.data;
    
    const [A, B, C, Dcoeff, E, F, G, Hcoeff] = h;
    for (let y = 0; y < destH; y++) {
      for (let x = 0; x < destW; x++) {
        const den = G * x + Hcoeff * y + 1;
        const xSrc = (A * x + B * y + C) / den;
        const ySrc = (Dcoeff * x + E * y + F) / den;
        const px = Math.round(xSrc);
        const py = Math.round(ySrc);
        const dstIdx = (y * destW + x) * 4;
        
        if (px >= 0 && px < srcW && py >= 0 && py < srcH) {
          const srcIdx = (py * srcW + px) * 4;
          dstPixels[dstIdx] = srcPixels[srcIdx];
          dstPixels[dstIdx + 1] = srcPixels[srcIdx + 1];
          dstPixels[dstIdx + 2] = srcPixels[srcIdx + 2];
          dstPixels[dstIdx + 3] = srcPixels[srcIdx + 3];
        } else {
          dstPixels[dstIdx] = 0;
          dstPixels[dstIdx + 1] = 0;
          dstPixels[dstIdx + 2] = 0;
          dstPixels[dstIdx + 3] = 0;
        }
      }
    }
    ctxOut.putImageData(dstData, 0, 0);
    currentCapturedImage = cropCanvas.toDataURL('image/png');
    exitEditMode(true);
  };
}

function applyWarpImage() {
  if (!currentCapturedImage) return;
  const img = new Image();
  img.src = currentCapturedImage;
  img.onload = () => {
    const scaleX = img.width / editorCanvas.width;
    const scaleY = img.height / editorCanvas.height;
    
    const S = warpPoints.map(p => ({ x: p.x * scaleX, y: p.y * scaleY }));
    
    // Calculate average width and height of selected quad in original space
    const avgW = (Math.hypot(S[1].x - S[0].x, S[1].y - S[0].y) + Math.hypot(S[2].x - S[3].x, S[2].y - S[3].y)) / 2;
    const avgH = (Math.hypot(S[3].x - S[0].x, S[3].y - S[0].y) + Math.hypot(S[2].x - S[1].x, S[2].y - S[1].y)) / 2;
    
    const destW = Math.max(20, Math.round(avgW));
    const destH = Math.max(20, Math.round(avgH));
    
    const warpCanvas = document.createElement('canvas');
    warpCanvas.width = destW;
    warpCanvas.height = destH;
    const ctxOut = warpCanvas.getContext('2d');
    
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = img.width;
    srcCanvas.height = img.height;
    const ctxSrc = srcCanvas.getContext('2d');
    ctxSrc.drawImage(img, 0, 0, img.width, img.height);
    
    const D = [
      { x: 0, y: 0 },
      { x: destW, y: 0 },
      { x: destW, y: destH },
      { x: 0, y: destH }
    ];
    
    const h = solveHomography(D, S);
    if (!h) {
      alert("Warping failed: Invalid quadrilateral geometry.");
      exitEditMode(false);
      return;
    }
    
    const srcData = ctxSrc.getImageData(0, 0, img.width, img.height);
    const srcPixels = srcData.data;
    const srcW = img.width;
    const srcH = img.height;
    const dstData = ctxOut.createImageData(destW, destH);
    const dstPixels = dstData.data;
    
    const [A, B, C, Dcoeff, E, F, G, Hcoeff] = h;
    for (let y = 0; y < destH; y++) {
      for (let x = 0; x < destW; x++) {
        const den = G * x + Hcoeff * y + 1;
        const xSrc = (A * x + B * y + C) / den;
        const ySrc = (Dcoeff * x + E * y + F) / den;
        const px = Math.round(xSrc);
        const py = Math.round(ySrc);
        const dstIdx = (y * destW + x) * 4;
        
        if (px >= 0 && px < srcW && py >= 0 && py < srcH) {
          const srcIdx = (py * srcW + px) * 4;
          dstPixels[dstIdx] = srcPixels[srcIdx];
          dstPixels[dstIdx + 1] = srcPixels[srcIdx + 1];
          dstPixels[dstIdx + 2] = srcPixels[srcIdx + 2];
          dstPixels[dstIdx + 3] = srcPixels[srcIdx + 3];
        } else {
          dstPixels[dstIdx] = 0;
          dstPixels[dstIdx + 1] = 0;
          dstPixels[dstIdx + 2] = 0;
          dstPixels[dstIdx + 3] = 0;
        }
      }
    }
    ctxOut.putImageData(dstData, 0, 0);
    currentCapturedImage = warpCanvas.toDataURL('image/png');
    exitEditMode(true);
  };
}

function solveHomography(D, S) {
  const M = [];
  const B = [];
  for (let i = 0; i < 4; i++) {
    const dx = D[i].x;
    const dy = D[i].y;
    const sx = S[i].x;
    const sy = S[i].y;
    M.push([ dx, dy, 1, 0, 0, 0, -dx * sx, -dy * sx ]);
    B.push(sx);
    M.push([ 0, 0, 0, dx, dy, 1, -dx * sy, -dy * sy ]);
    B.push(sy);
  }
  return solveSystem8x8(M, B);
}

function solveSystem8x8(M, B) {
  const n = 8;
  for (let i = 0; i < n; i++) {
    let maxEl = Math.abs(M[i][i]);
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(M[k][i]) > maxEl) {
        maxEl = Math.abs(M[k][i]);
        maxRow = k;
      }
    }
    const tmpM = M[maxRow];
    M[maxRow] = M[i];
    M[i] = tmpM;
    const tmpB = B[maxRow];
    B[maxRow] = B[i];
    B[i] = tmpB;
    
    if (Math.abs(M[i][i]) < 1e-9) return null;
    for (let k = i + 1; k < n; k++) {
      const c = -M[k][i] / M[i][i];
      for (let j = i; j < n; j++) {
        if (i === j) M[k][j] = 0;
        else M[k][j] += c * M[i][j];
      }
      B[k] += c * B[i];
    }
  }
  const X = new Array(n);
  for (let i = n - 1; i >= 0; i--) {
    X[i] = B[i] / M[i][i];
    for (let k = i - 1; k >= 0; k--) {
      B[k] -= M[k][i] * X[i];
    }
  }
  return X;
}

// Binds for Crop and Warp buttons
document.getElementById('btnCropMode').addEventListener('click', () => enterEditMode('crop'));
document.getElementById('btnWarpMode').addEventListener('click', () => enterEditMode('warp'));
document.getElementById('btnApplyEdit').addEventListener('click', () => {
  if (editMode === 'crop') applyCropImage();
  else if (editMode === 'warp') applyWarpImage();
});
document.getElementById('btnCancelEdit').addEventListener('click', () => exitEditMode(false));

// Emulator Event Listeners
if (selectCameraInput) {
  selectCameraInput.addEventListener('change', () => {
    playSound('click');
  });
}

if (emuToggleWobble) {
  emuToggleWobble.addEventListener('change', (e) => {
    emulatorState.wobble = e.target.checked;
  });
}

if (emuSliderSpeed) {
  emuSliderSpeed.addEventListener('input', (e) => {
    emulatorState.wobbleSpeed = parseFloat(e.target.value);
    emuValSpeed.textContent = `${emulatorState.wobbleSpeed.toFixed(1)}x`;
  });
}

if (emuSelectTarget) {
  emuSelectTarget.addEventListener('change', (e) => {
    playSound('click');
    emulatorState.activeTargetIndex = parseInt(e.target.value, 10);
  });
}

if (emuVideoFile) {
  emuVideoFile.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      if (emulatorState.videoURL) URL.revokeObjectURL(emulatorState.videoURL);
      emulatorState.videoURL = URL.createObjectURL(file);
      showFlash("Mock video uploaded successfully!");
    }
  });
}

// Proactively run initialization
window.addEventListener('load', async () => {
  // Set default labels
  await loadSavedMarkers();
  if (activeMarkers.length > 0) {
    switchMode('ar'); // Default to AR if markers exist
  } else {
    switchMode('creation'); // Auto-start in Creation mode if library is empty
  }
});
