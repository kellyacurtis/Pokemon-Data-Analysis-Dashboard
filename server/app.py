from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler
from sklearn.manifold import MDS
from sklearn.cluster import KMeans
from kneed import KneeLocator


# initialize flask app and enable CORS for all routes
app = Flask(__name__, static_folder="../client")
CORS(app, origins="*", supports_credentials=True)

# route to serve html
@app.route("/")
def serve_index():
    return send_from_directory("../client", "index.html")

# route to serve static files js css
@app.route("/<path:filename>")
def serve_static(filename):
    return send_from_directory("../client", filename)

# route to serve the dataset file csv
@app.route("/data/pokedex")
def serve_csv():
    return send_from_directory("../", "pokedex_(Update_04.21).csv")  # Adjust path
#-------------------------------------------------------------------------
#helper functions
# get optimal number of clusters using the elbow method
def get_k(X, requested_k=None):
    # try clusters from size 1 to 10
    k_values = list(range(1, 11))

    # store mse score for each k
    inertias = []
    kmeans_models = {}

    # iterate over each k 
    for k in k_values:
        # initialize k-means with current k
        kmeans = KMeans(n_clusters=k, random_state=42, n_init=10)
        #fit model to data
        kmeans.fit(X)
        # save mse scores 
        inertias.append(kmeans.inertia_)
        kmeans_models[k] = kmeans

    # use elbow method to find optimal k
    knee_locator = KneeLocator(k_values, inertias, curve="convex", direction="decreasing")
    elbow_k = knee_locator.knee or 3
    # choose requested_k if valid, else use elbow k
    selected_k = requested_k if requested_k in kmeans_models else elbow_k
    cluster_labels = kmeans_models[selected_k].labels_.tolist()

    return cluster_labels, selected_k, inertias, elbow_k

# compute MDS projection of feature matrix
def compute_mds(X, n_components=2, dissimilarity="euclidean", random_state=42):
    # initialize MDS 
    mds = MDS(n_components=n_components, dissimilarity=dissimilarity, random_state=random_state)
    # fit and transform data
    coords = mds.fit_transform(X)
    return coords

# compute MDS for variables based of corr distancez 
def compute_variable_mds(df, features):
    # compute absolute correlation matrix
    corr = df[numerical_features].corr().abs()
    # display full correlation matrix
    pd.set_option("display.max_rows", None)
    pd.set_option("display.max_columns", None)
    pd.set_option("display.width", None)
    pd.set_option("display.float_format", lambda x: f"{x:.2f}")

    # print("🔗 Absolute Correlation Matrix (|r|):\n")
    # print(df_final[numerical_features].corr().abs())

    # correlation to distance
    dist = 1 - corr
    # zero out self-distances
    np.fill_diagonal(dist.values, 0) 

    # initialize MDS 
    mds = MDS(n_components=2, dissimilarity="precomputed", random_state=42)
    # compute MDS coordinates
    coords = mds.fit_transform(dist)

    # convert to df and add feature labels
    mds_df = pd.DataFrame(coords, columns=["x", "y"])
    mds_df["feature"] = numerical_features
    return mds_df

# get stratified sampling for representative data across clusters
def stratified_sample(df, cluster_col="cluster", total_samples=500):

    # get clustering and sample based on cluster sizes 
    cluster_sizes = df[cluster_col].value_counts(normalize=True)
    samples_per_cluster = (cluster_sizes * total_samples).round().astype(int)

    # adjust for rounding error
    diff = total_samples - samples_per_cluster.sum()
    if diff != 0:
        # find largest cluster
        largest = samples_per_cluster.idxmax()
        # adjust largest cluster
        samples_per_cluster[largest] += diff

    sampled_dfs = []
    # sample from each cluster proportionally
    for cluster_label, n_samples in samples_per_cluster.items():
        # filter data by cluster and take sample 
        cluster_df = df[df[cluster_col] == cluster_label]
        sampled_cluster = cluster_df.sample(n=n_samples, random_state=42)
        # add sampled rows from this cluster to sampled list
        sampled_dfs.append(sampled_cluster)

    # combine all sampled rows into a df 
    sampled_df = pd.concat(sampled_dfs).reset_index(drop=True)

    return sampled_df


# load dataset into dataframe
df = pd.read_csv("../pokedex_(Update_04.21).csv")

# select numerical features for pca 
numerical_features = ["height_m", "weight_kg", "hp", "attack", "defense", "speed", "sp_attack", "sp_defense", "total_points", "catch_rate"]
categorical_features = ["type_1", "type_2", "status", "growth_rate", "base_friendship"]

df_final = df.copy()
# fill missing weight and catch rates with overall average and categorical variables with unknown
df_final['weight_kg'] = df_final['weight_kg'].fillna(df['weight_kg'].mean())
df_final['catch_rate'] = df_final['catch_rate'].fillna(df['catch_rate'].mean())
df_final["height_m"] = df_final["height_m"].clip(upper=df_final["height_m"].quantile(0.99))

for col in categorical_features:
    df_final[col] = df_final[col].astype("object").fillna("Unknown")

missing_features = df_final[numerical_features].isnull().sum()
print("Missing values per column:")
print(missing_features)

# clustering prep standardizing data 
scaler = StandardScaler()
df_cluster_input = df_final[numerical_features].copy()
X = scaler.fit_transform(df_cluster_input)

# Assign clusters 
cluster_labels, selected_k, _, _ = get_k(X)
df_final["cluster"] = cluster_labels

# call stratified sample on the clusters
shared_sampled_df = df_final.sort_values(by="pokedex_number").head(500).reset_index(drop=True)




@app.route('/api/get_mds_data')
def get_mds_data():
    # get the numerical variables 
    sampled_features = shared_sampled_df[numerical_features].copy()
    # fill any missing with mean
    sampled_features = sampled_features.fillna(df[numerical_features].mean())
    # get mds on sampled features 
    X_sampled = scaler.transform(sampled_features)  
    mds_coords = compute_mds(X_sampled)

    # create mds df for the coordinates 
    mds_df = pd.DataFrame(mds_coords, columns=["x", "y"])
    
    # get the features for the display on frontend
    # assign all shared features to MDS DF
    mds_df["name"] = shared_sampled_df["name"].values
    mds_df["type1"] = shared_sampled_df["type_1"].values
    mds_df["type2"] = shared_sampled_df["type_2"].values
    mds_df["cluster"] = shared_sampled_df["cluster"].values
    mds_df["hp"] = shared_sampled_df["hp"].values
    mds_df["attack"] = shared_sampled_df["attack"].values
    mds_df["defense"] = shared_sampled_df["defense"].values
    mds_df["speed"] = shared_sampled_df["speed"].values
    mds_df["sp_attack"] = shared_sampled_df["sp_attack"].values
    mds_df["sp_defense"] = shared_sampled_df["sp_defense"].values
    mds_df["total_points"] = shared_sampled_df["total_points"].values
    mds_df["height_m"] = shared_sampled_df["height_m"].values
    mds_df["weight_kg"] = shared_sampled_df["weight_kg"].values
    mds_df["catch_rate"] = shared_sampled_df["catch_rate"].values

    #ensure no NaN is present 
    mds_df = mds_df.fillna("")
    print("Null check:")
    print(mds_df.isnull().sum())
    print("Cluster distribution in MDS plot:")
    print(mds_df["cluster"].value_counts().sort_index())
    print("Full dataset cluster distribution:")
    print(df_final["cluster"].value_counts().sort_index())
    print(shared_sampled_df["cluster"].value_counts().sort_index())


    # clip to fix extreme outliers 
    # get bounds to filter extreme values
    x_bounds = np.percentile(mds_df["x"], [1, 99])
    y_bounds = np.percentile(mds_df["y"], [1, 99])
    # filter out those extreme values based on bounds
    mds_df = mds_df[
        (mds_df["x"] >= x_bounds[0]) & (mds_df["x"] <= x_bounds[1]) &
        (mds_df["y"] >= y_bounds[0]) & (mds_df["y"] <= y_bounds[1])
    ].reset_index(drop=True)
    
    # prepare final data to return to frontend
    mds_data = {
        "mds_coords": mds_df.to_dict(orient="records"),
        "n_components": 2,
        "num_samples": len(mds_df)
    }
    return jsonify(mds_data)

@app.route('/api/get_mds_variables')
def get_mds_variables():
    # compute mds coordinates for variables
    variable_mds_df = compute_variable_mds(df_final, numerical_features)
    return jsonify(variable_mds_df.to_dict(orient="records"))

@app.route('/api/get_pcp_data')
def get_pcp_data():
    # combine our num and cat variables to add to pcp 
    numerical_features = ["hp", "attack", "defense", "speed", "sp_attack", "sp_defense", "total_points", "catch_rate"]
    categorical_features = ["type_1", "type_2", "status"]

    pcp_features = numerical_features + categorical_features
    # extract just the shared sampled data for these features + cluster + name
    pcp_df = shared_sampled_df[pcp_features + ["name", "type_1", "type_2", "cluster"]].copy()

    # fxill any remaining missing values with empty string to ensure frontend safety
    pcp_df = pcp_df.fillna("") 
    return jsonify(pcp_df.to_dict(orient="records"))

@app.route('/api/get_radar_data')
def get_radar_data():
    # Make a copy of the stratified sample to avoid modifying the shared global
    radar_df = shared_sampled_df.copy()

    # Normalize numerical features locally using min-max scaling
    radar_df = normalize_features_for_radar(radar_df, numerical_features)

    # Define which columns to return
    radar_features = [f"{col}_norm" for col in numerical_features]
    fields_to_return = ["name"] + radar_features + ["type_1", "type_2", "cluster"]

    # Extract just the necessary fields and ensure safety for frontend
    radar_df = radar_df[fields_to_return].fillna("")
    
    return jsonify(radar_df.to_dict(orient="records"))

@app.route("/api/get_type1_avg_stats")
def get_type1_avg_stats():
    df = shared_sampled_df.copy()
    stats = ["hp", "attack", "defense", "sp_attack", "sp_defense", "speed", "total_points"]
    df["type_1"] = df["type_1"].fillna("None")
    avg_df = df.groupby("type_1")[stats].mean().reset_index()
    return jsonify(avg_df.to_dict(orient="records"))

@app.route("/api/get_total_points_hist")
def get_total_points_hist():
    df = shared_sampled_df.copy()
    df["status"] = df["status"].fillna("Non-Legendary")
    df["legendary"] = df["status"].apply(lambda s: "Legendary" if "Legendary" in s else "Non-Legendary")

    bins = list(range(200, 801, 50))
    hist_data = []

    for label in ["Non-Legendary", "Legendary"]:
        subset = df[df["legendary"] == label]
        counts, bin_edges = pd.cut(subset["total_points"], bins=bins, right=False).value_counts(sort=False).values, bins
        for i in range(len(counts)):
            hist_data.append({
                "bin_start": bin_edges[i],
                "bin_end": bin_edges[i+1],
                "label": label,
                "count": int(counts[i])
            })

    return jsonify(hist_data)


from sklearn.preprocessing import MinMaxScaler

def normalize_features_for_radar(df, features):

    scaler = MinMaxScaler()
    normalized = scaler.fit_transform(df[features])
    norm_df = pd.DataFrame(normalized, columns=[f"{col}_norm" for col in features])
    df = pd.concat([df.reset_index(drop=True), norm_df], axis=1)
    return df

def generate_type_cooccurrence_matrix(csv_path, output_path=None, fill_value="None"):
    # Load dataset
    df = pd.read_csv(csv_path)

    # Fill missing type_2
    df['type_2'] = df['type_2'].fillna(fill_value)

    # Get sorted list of all unique types
    all_types = sorted(set(df['type_1'].unique()) | set(df['type_2'].unique()))
    type_index = {t: i for i, t in enumerate(all_types)}

    # Initialize square matrix
    matrix = np.zeros((len(all_types), len(all_types)), dtype=int)

    # Fill matrix
    for _, row in df.iterrows():
        i = type_index[row['type_1']]
        j = type_index[row['type_2']]
        matrix[i][j] += 1
        if row['type_1'] != row['type_2']:
            matrix[j][i] += 1

    # Create DataFrame
    matrix_df = pd.DataFrame(matrix, index=all_types, columns=all_types)

    # Optionally save to CSV
    if output_path:
        matrix_df.to_csv(output_path)

    return matrix_df

# @app.route("/api/get_chord_data")
# def get_chord_data():
#     df = shared_sampled_df.copy()
#     df['type_2'] = df['type_2'].fillna("None")

#     all_types = sorted(set(df['type_1'].unique()) | set(df['type_2'].unique()))
#     type_index = {t: i for i, t in enumerate(all_types)}
#     matrix = np.zeros((len(all_types), len(all_types)), dtype=int)

#     for _, row in df.iterrows():
#         i = type_index[row['type_1']]
#         j = type_index[row['type_2']]
#         matrix[i][j] += 1
#         if row['type_1'] != row['type_2']:
#             matrix[j][i] += 1

#     matrix_df = pd.DataFrame(matrix, index=all_types, columns=all_types)

#     return jsonify({
#         "labels": matrix_df.columns.tolist(),
#         "matrix": matrix_df.values.tolist()
#     })

@app.route('/api/get_chord_data')
def get_chord_data():
    types = sorted(set(df_final["type_1"].dropna().unique()).union(df_final["type_2"].dropna().unique()))
    type_to_idx = {t: i for i, t in enumerate(types)}
    matrix = np.zeros((len(types), len(types)), dtype=int)

    for _, row in df_final.iterrows():
        t1 = row["type_1"]
        t2 = row["type_2"] if pd.notna(row["type_2"]) else t1
        i, j = type_to_idx[t1], type_to_idx[t2]
        matrix[i][j] += 1
        if i != j:
            matrix[j][i] += 1

    return jsonify({
        "labels": types,
        "matrix": matrix.tolist()
    })



if __name__ == "__main__":
    app.run(debug=True)

