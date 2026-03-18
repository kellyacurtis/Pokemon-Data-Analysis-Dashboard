# Kelly Curtis - 111426168
# CSE 564: lab 2b

CSE564-LAB2B
│── client/                # Frontend files
│   ├── index.html         # Main HTML file
│   ├── script.js          # JavaScript file for D3.js visualization
│   ├── styles.css         # Styling for the web application
│── server/                # Backend files
│   ├── app.py             # Flask server for PCA and K-Means clustering
│── pokedex_(Update_04.21).csv  # Dataset used for analysis
│── README.md              # Documentation file
│── Kelly Curtis CSE 564 Lab 2b Report.pdf  # Lab report

Please ensure the following dependencies including Python 3 are installed:
pip install flask flask-cors numpy pandas scikit-learn kneed

In the terminal run:

- cd /path/to/flask-app (in my case "cd /Users/kellycurtis/Documents/kelly-curtis-CSE564-lab2b/server")
- python3 app.py

This should be running at http://127.0.0.1:5000/.