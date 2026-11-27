@echo off
cd /d "%~dp0"
echo Starting RQ2 Adaptive Workspace Demo at http://localhost:8765 ...
start "" http://localhost:8765
python server.py 8765
