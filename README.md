# Pokémon Data Analysis Dashboard

## Overview

This project is a full-stack data visualization dashboard for exploring patterns in Pokémon data. It combines dimensionality reduction and clustering techniques with interactive visualizations to make complex relationships in the dataset easier to understand.

---

## Project Structure

```bash
CSE564-FinalProject2/
│── client/
│   ├── index.html
│   ├── script.js
│   ├── styles.css
│
│── server/
│   ├── app.py
│
│── pokedex_(Update_04.21).csv
│── README.md
```

---

## Requirements

Make sure you have Python 3 installed. Then install the required dependencies:

```bash
pip install flask flask-cors numpy pandas scikit-learn kneed
```

---

## How to Run

1. Navigate to the server directory:

```bash
cd server
```

2. Start the Flask server:

```bash
python3 app.py
```

3. Open your browser and go to:

```
http://127.0.0.1:5000/
```

---

## Features

* Dimensionality reduction using MDS
* Clustering with K-Means
* Data preprocessing and scaling
* Interactive visualizations using D3.js
* Full-stack integration with a Flask backend

---

## Tech Stack

* Python (Flask, NumPy, Pandas, scikit-learn)
* JavaScript (D3.js)
* HTML/CSS

---

## Notes

* The frontend communicates with the Flask backend for data processing
* The dataset is included in the repository
* The project is designed to explore relationships between Pokémon stats through interactive visualization
