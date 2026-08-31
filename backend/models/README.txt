This directory must contain your trained YOLO11n model file: best.pt

Expected path: backend/models/best.pt

IMPORTANT:
- The file "best.pt" must be a valid PyTorch model file (not a directory).
- It should be loadable with: from ultralytics import YOLO; model = YOLO("models/best.pt")
- Do NOT rename it.
- Do NOT delete it.
- Do NOT retrain it — this is your pre-trained model.

If you see a "best.pt" directory here instead of a file, your ZIP archive was 
extracted incorrectly (macOS ZIP colon artifact). Copy your actual .pt file here.
