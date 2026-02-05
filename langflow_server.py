#!/usr/bin/env python3
"""
Langflow server startup script for the Consulting Artifact Engine.
Runs Langflow on port 7860 with the OpenAI API key from environment.
"""
import os
import subprocess
import sys

def main():
    # Set OpenAI API key from environment
    openai_key = os.environ.get("OPENAI_API_KEY")
    if openai_key:
        print("OpenAI API key detected, Langflow agents will use it.")
    else:
        print("Warning: OPENAI_API_KEY not set. Some agents may not work.")
    
    # Run Langflow
    # --host 0.0.0.0 to allow external connections
    # --port 7860 is the default Langflow port
    # --no-open-browser to skip auto-opening browser
    cmd = [
        sys.executable, "-m", "langflow", "run",
        "--host", "0.0.0.0",
        "--port", "7860",
        "--no-open-browser"
    ]
    
    print(f"Starting Langflow server on port 7860...")
    print(f"Access the visual flow builder at: https://<your-repl-url>:7860")
    
    try:
        subprocess.run(cmd, check=True)
    except KeyboardInterrupt:
        print("\nLangflow server stopped.")
    except subprocess.CalledProcessError as e:
        print(f"Error starting Langflow: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()
