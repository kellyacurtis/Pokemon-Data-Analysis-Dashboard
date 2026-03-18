const clusterColorMap = {
  0: "#E64A33", 
  1: "#377EB8",
  2: "#FFB400"
};

const typeColorMap = {
  "Normal": "#A8A77A",
  "Fire": "#EE8130",
  "Water": "#6390F0",
  "Electric": "#F7D02C",
  "Grass": "#7AC74C",
  "Ice": "#96D9D6",
  "Fighting": "#C22E28",
  "Poison": "#A33EA1",
  "Ground": "#E2BF65",
  "Flying": "#A98FF3",
  "Psychic": "#F95587",
  "Bug": "#A6B91A",
  "Rock": "#B6A136",
  "Ghost": "#735797",
  "Dragon": "#6F35FC",
  "Dark": "#705746",
  "Steel": "#B7B7CE",
  "Fairy": "#D685AD",
  "None": "#CCCCCC"  // fallback
};

const state = {
  slot1: null,
  slot2: null,
  variableClickOrder: [],
  selectedType: null,
  selectedTypePair: null,
  selectedPokemonNames: [], 
  pcp_data: [] ,
  selectedTypeBar: null 

};

const selectedPokemon = [];
let radarDataset = {}; 
let dragged = {};
let histogramBrush = null;
let histogramBrushGroup = null;


function enrichWithStats(pokemon) {
  const radar = radarDataset[pokemon.name.trim().toLowerCase()];
  const pcp = state.pcp_data.find(p => p.name.trim().toLowerCase() === pokemon.name.trim().toLowerCase());
  const enriched = { ...radar };
  ["hp", "attack", "defense", "sp_attack", "sp_defense", "speed", "catch_rate", "total_points"].forEach(stat => {
    enriched[stat] = pcp[stat];
  });
  return enriched;
}

function onPokemonClick(pokemonData) {
  const name = pokemonData.name.trim();
  const key = name.toLowerCase();

  if (!radarDataset[key]) {
    console.warn("Radar data not found for", name);
    return;
  }

  const isSlot1 = state.slot1 && state.slot1.name.trim().toLowerCase() === key;
  const isSlot2 = state.slot2 && state.slot2.name.trim().toLowerCase() === key;

  if (isSlot1) {
    state.slot1 = null;
  } else if (isSlot2) {
    state.slot2 = null;
  } else if (!state.slot1) {
    state.slot1 = pokemonData;
  } else if (!state.slot2) {
    state.slot2 = pokemonData;
  } else {
    return;
  }

  selectedPokemon.length = 0;
  [state.slot1, state.slot2].forEach(p => {
    if (p) {
      const radar = radarDataset[p.name.trim().toLowerCase()];
      const pcp = state.pcp_data.find(q => q.name.trim().toLowerCase() === p.name.trim().toLowerCase());
      if (radar && pcp) {
        const enriched = { ...radar };
        ["hp", "attack", "defense", "sp_attack", "sp_defense", "speed", "catch_rate", "total_points"].forEach(stat => {
          enriched[stat] = pcp[stat];
        });
        selectedPokemon.push(enriched);
      }
    }
  });

  if (selectedPokemon.length === 2) {
    drawRadarPlot(selectedPokemon[0], selectedPokemon[1]);
  } else if (selectedPokemon.length === 1) {
    drawRadarPlot(selectedPokemon[0], selectedPokemon[0]);
  } else {
    const defaults = ["bulbasaur", "charmander"];
    const defaultPokemon = defaults.map(name => {
      const radar = radarDataset[name];
      const pcp = state.pcp_data.find(p => p.name.trim().toLowerCase() === name);
      const enriched = { ...radar };
      ["hp", "attack", "defense", "sp_attack", "sp_defense", "speed", "catch_rate", "total_points"].forEach(stat => {
        enriched[stat] = pcp[stat];
      });
      return enriched;
    });
    drawRadarPlot(defaultPokemon[0], defaultPokemon[1]);
  }

  draw_pcp_plot(state.pcp_data);
}



document.addEventListener("DOMContentLoaded", function () {

fetch_pcp_data();
fetch_avg_stat_data();
d3.select("#violin-toggle").on("change", function() {
  const visible = this.checked;
  d3.select("#violinPlot").style("display", visible ? "block" : "none");
});
d3.select("#reset-button").on("click", () => {
  // Clear selected Pokémon
  state.slot1 = null;
  state.slot2 = null;

  // Clear all brushes
  state.axisBrushes = {};
  state.selectedType = null;
  state.selectedTypeBar = null;
  state.selectedTypePair = null;
  state.variableClickOrder = [];
  state.axisOrder = null;

  // Clear histogram brush
  if (histogramBrushGroup) {
    histogramBrushGroup.call(histogramBrush.move, null);
  }

  // Re-render everything using full data
  const selectedStat = d3.select("#histogram-stat-select").property("value");
  draw_pcp_plot(state.pcp_data);
  drawRadarPlot(radarDataset["bulbasaur"], radarDataset["charmander"]);
  drawStatHistogram(state.pcp_data, selectedStat);
  drawStatScatterPlot(state.pcp_data);
  drawViolinPlot(state.pcp_data, true);
});


setTimeout(fetch_radar_data, 200);
d3.select("#pcpPlot").on("click", () => {
  state.selectedPokemonName = null;
  draw_pcp_plot(state.pcp_data);
});

});
d3.select("#histogram-stat-select").on("change", function() {
  const selectedStat = this.value;

  const histData = (state.filteredForHistogram && state.selectedTypeBar)
    ? state.pcp_data.filter(d => d.type_1 === state.selectedTypeBar)
    : state.pcp_data;

  drawStatHistogram(histData, selectedStat);
});


d3.select("#x-stat-select").on("change", () => {
if (state.pcp_data) drawStatScatterPlot(state.pcp_data);
});

d3.select("#y-stat-select").on("change", () => {
if (state.pcp_data) drawStatScatterPlot(state.pcp_data);
});


// function fetch_chord_data() {
//   d3.json("http://127.0.0.1:5000/api/get_chord_data")
//   .then(data => {
//     const cleaned = cleanChordData(data.matrix, data.labels);
//     drawChordDiagram(cleaned.matrix, cleaned.labels);
//   })
//   .catch(err => console.error("Chord data error:", err));

// }

fetch_avg_stat_data();
// document.getElementById("stat-select").addEventListener("change", () => {
// draw_simple_bar_chart(state.avgStatsByType);
// });

function fetch_avg_stat_data() {
  fetch("http://127.0.0.1:5000/api/get_type1_avg_stats")
    .then(res => res.json())
    .then(data => {
      state.avgStatsByType = data;
      // draw_simple_bar_chart(data);
    })
    .catch(err => console.error("Failed to load stat averages", err));
}



function fetch_pcp_data() {
  d3.json("http://127.0.0.1:5000/api/get_pcp_data")
    .then(response => {
      console.log("Loaded PCP Data:", response);
      state.pcp_data = response;
      draw_pcp_plot(response);
      drawStatScatterPlot(response);
      drawViolinPlot(response);
      drawStatHistogram(response, "total_points");

      
    })
    .catch(error => {
      console.error("Error loading PCP data:", error);
    });
}

function fetch_radar_data() {
  fetch("http://127.0.0.1:5000/api/get_radar_data", { mode: 'cors' })
      .then(response => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.json();
      })
      .then(response => {
          console.log("Radar data loaded:", response);
          radarDataset = {};
          response.forEach(p => {
              radarDataset[p.name.trim().toLowerCase()] = p;
          });

          // Get the first two Pokémon alphabetically
          const allNames = Object.keys(radarDataset).sort();
          if (allNames.length >= 2) {
            const poke1Name = "bulbasaur";
            const poke2Name = "charmander";
            const poke1 = radarDataset[poke1Name];
            const poke2 = radarDataset[poke2Name];

              // ✅ Add this: Lookup raw stats from pcp_data
              const pcpMap = {};
              state.pcp_data.forEach(p => {
                  pcpMap[p.name.trim().toLowerCase()] = p;
              });

              ["hp", "attack", "defense", "sp_attack", "sp_defense", "speed", "catch_rate", "total_points"].forEach(stat => {
                  if (pcpMap[poke1Name]) poke1[stat] = pcpMap[poke1Name][stat];
                  if (pcpMap[poke2Name]) poke2[stat] = pcpMap[poke2Name][stat];
              });

              selectedPokemon.length = 0;
              selectedPokemon.push(poke1, poke2);
              drawRadarPlot(poke1, poke2);
          } else {
              drawRadarPlot(); // fallback to empty state
          }
      })
      .catch(error => {
          console.error("Error loading radar data:", error);
          drawRadarPlot();  // fallback to empty state
      });
}


function drawRadarPlot(poke1, poke2) {
  const stats = ["hp_norm", "attack_norm", "defense_norm", "sp_attack_norm", "sp_defense_norm", "speed_norm", "catch_rate_norm", "total_points_norm"];
  const rawStats = ["hp", "attack", "defense", "sp_attack", "sp_defense", "speed", "catch_rate", "total_points"];
  const labels = ["HP", "Attack", "Defense", "Sp. Atk", "Sp. Def", "Speed", "Catch Rate", "Total"];

  const rawData = [poke1, poke2].map(p => stats.map(stat => +p[stat]));
  const normalizedData = rawData;

  const svg = d3.select("#radarPlot");
  const width = 300, height = 300;
  const radius = 100;
  const centerX = width / 2 + 10;
  const centerY = height / 2 + 50;

  const angleSlice = (Math.PI * 2) / stats.length;
  const line = d3.lineRadial()
    .curve(d3.curveLinearClosed)
    .radius(d => d * radius)
    .angle((d, i) => i * angleSlice);

  let g = svg.select("g.radar-wrapper");
  if (g.empty()) {
    svg.selectAll("*").remove();
    g = svg.append("g")
      .attr("class", "radar-wrapper");

    for (let i = 1; i <= 5; i++) {
      g.append("circle")
        .attr("cx", centerX)
        .attr("cy", centerY)
        .attr("r", (i / 5) * radius)
        .attr("fill", "none")
        .attr("stroke", "#ccc")
        .attr("stroke-dasharray", "2,2");
    }

    labels.forEach((label, i) => {
      const angle = i * angleSlice - Math.PI / 2;
      let labelRadius = radius * 1.15;
      const angleDegrees = angle * (180 / Math.PI);
      if (Math.abs(angleDegrees) < 20 || Math.abs(angleDegrees - 180) < 20) {
        labelRadius = radius * 1.3;
      }
      const x = centerX + labelRadius * Math.cos(angle);
      const y = centerY + labelRadius * Math.sin(angle);

      g.append("line")
        .attr("x1", centerX).attr("y1", centerY)
        .attr("x2", centerX + radius * Math.cos(angle))
        .attr("y2", centerY + radius * Math.sin(angle))
        .attr("stroke", "#ccc");

      g.append("text")
        .attr("x", x)
        .attr("y", y)
        .attr("text-anchor", "middle")
        .attr("font-size", "11px")
        .attr("fill", "#f0f0f0")
        .text(label);
    });
  }

  const color1 = d3.color(clusterColorMap[poke1.cluster] || "#ccc").copy({ opacity: 0.25 });
  const color2 = d3.color(clusterColorMap[poke2.cluster] || "#ccc").copy({ opacity: 0.25 });
  const stroke1 = d3.color(clusterColorMap[poke1.cluster] || "#ccc");
  const stroke2 = d3.color(clusterColorMap[poke2.cluster] || "#ccc");

  [[poke1, color1, stroke1], [poke2, color2, stroke2]].forEach(([poke, fill, stroke], idx) => {
    const pathId = `radar-path-${idx}`;
    let radarPath = g.select(`#${pathId}`);
    if (radarPath.empty()) {
      radarPath = g.append("path")
        .attr("id", pathId)
        .attr("transform", `translate(${centerX}, ${centerY})`)
        .datum(normalizedData[idx])
        .attr("fill", fill)
        .attr("stroke", stroke)
        .attr("stroke-width", 2)
        .attr("opacity", 0.8)
        .attr("d", line);
    } else {
      radarPath
        .datum(normalizedData[idx])
        .transition()
        .duration(750)
        .attr("d", line)
        .attr("fill", fill)
        .attr("stroke", stroke);
    }
  });

  const tooltip = d3.select("#radar-tooltip").empty()
    ? d3.select("body").append("div").attr("id", "radar-tooltip").attr("class", "tooltip").style("display", "none")
    : d3.select("#radar-tooltip");

  g.selectAll(".stat-point").remove();
  [1, 0].forEach(idx => {
    normalizedData[idx].forEach((val, i) => {
      const angle = i * angleSlice - Math.PI / 2;
      const x = centerX + val * radius * Math.cos(angle);
      const y = centerY + val * radius * Math.sin(angle);

      g.append("circle")
        .attr("class", "stat-point")
        .attr("cx", x)
        .attr("cy", y)
        .attr("r", 4)
        .style("fill", "transparent")
        .style("stroke", "transparent")
        .on("mouseover", function (event) {
          const currentPoke = (poke1.name === poke2.name) ? poke1 : (idx === 0 ? poke1 : poke2);
          tooltip.style("display", "block")
            .html(`<b>${currentPoke.name}</b><br>${labels[i]}: ${currentPoke[rawStats[i]]}`);
        })
        .on("mousemove", function (event) {
          tooltip.style("left", (event.pageX + 10) + "px")
            .style("top", (event.pageY - 20) + "px");
        })
        .on("mouseout", function () {
          tooltip.style("display", "none");
        });
    });
  });

  const titleText = poke1.name === poke2.name ? poke1.name : `${poke1.name} vs ${poke2.name}`;
  let title = svg.selectAll(".radar-title").data([titleText]);

  title.enter()
    .append("text")
    .attr("class", "radar-title")
    .attr("x", centerX)
    .attr("y", centerY - radius - 35)
    .attr("text-anchor", "middle")
    .attr("font-size", "12px")
    .attr("fill", "#E64A33")
    .style("opacity", 0)
    .text(titleText)
    .transition()
    .duration(500)
    .style("opacity", 1);

  title.transition()
    .duration(300)
    .style("opacity", 0)
    .transition()
    .duration(500)
    .style("opacity", 1)
    .text(titleText);

  svg.selectAll("foreignObject").remove(); // ensure no old tables stack
  const container = svg.append("foreignObject")
    .attr("x", centerX + radius + 40)
    .attr("y", centerY - radius)
    .attr("width", 300)
    .attr("height", 2 * radius);

  const div = container.append("xhtml:div")
    .style("display", "flex")
    .style("flex-direction", "row")
    .style("gap", "20px")
    .style("font-size", "12px")
    .style("justify-content", "center");

  const pokesToRender = poke1.name === poke2.name ? [poke1] : [poke1, poke2];

  pokesToRender.forEach((poke) => {
    const clusterColor = clusterColorMap[poke.cluster] || "#ccc";
    const table = document.createElement("table");
    table.style.fontSize = "12px";
    table.style.display = "inline-block";
    table.style.color = clusterColor;

    const caption = document.createElement("caption");
    caption.innerText = poke.name;
    caption.style.fontWeight = "bold";
    caption.style.color = clusterColor;
    table.style.color = "#f0f0f0";

    table.appendChild(caption);

    rawStats.forEach((stat, j) => {
      const row = document.createElement("tr");
      const labelCell = document.createElement("td");
      labelCell.innerText = labels[j] + ": ";
      const valueCell = document.createElement("td");
      valueCell.innerText = poke[stat];
      row.appendChild(labelCell);
      row.appendChild(valueCell);
      table.appendChild(row);
    });

    div.node().appendChild(table);
  });
}


// Ensure this is defined globally before draw_pcp_plot is called
state.axisBrushes = {};
state.axisOrder = newOrder;

draw_pcp_plot(state.pcp_data, state.axisOrder);
function draw_pcp_plot(data, axisOrder = null, shouldTransition = false)
{
  
  const svg = d3.select("#pcpPlot");
  const width = +svg.attr("width");
  const height = +svg.attr("height");
  const margin = { top: 30, right: 30, bottom: 10, left: 30 };

  const dimensions = axisOrder || Object.keys(data[0]).filter(d => d !== "name" && d !== "cluster");

  const y = {};
  dimensions.forEach(dim => {
    y[dim] = isNaN(data[0][dim])
      ? d3.scalePoint().domain([...new Set(data.map(d => d[dim]))]).range([height - margin.bottom, margin.top])
      : d3.scaleLinear().domain(d3.extent(data, d => +d[dim])).range([height - margin.bottom, margin.top]);
  });

  const x = d3.scalePoint().range([margin.left, width - margin.right]).padding(0).domain(dimensions);

  const typeDomain = Object.keys(typeColorMap);
  const color = d3.scaleOrdinal().domain(typeDomain).range(typeDomain.map(type => typeColorMap[type] || "#ccc"));

  function path(d) {
    const coords = dimensions.map(p => {
      const val = d[p];
      const scale = y[p];
      const scaledVal = scale(val);
      return (val === undefined || val === null || isNaN(scaledVal)) ? null : [x(p), scaledVal];
    });
    return d3.line()(coords.filter(pt => pt !== null));
  }

  const filteredData = (data || state.pcp_data).filter(d => {
    const passesBrush = Object.entries(state.axisBrushes).every(([key, [min, max]]) => {
      const val = d[key];
      return val >= min && val <= max;
    });
  
    const passesType = !state.selectedTypeBar || d.type_1 === state.selectedTypeBar;
  
    return passesBrush && passesType;
  });
const filteredNames = new Set(filteredData.map(d => d.name));

  

const lines = svg.selectAll(".line").data(filteredData.filter(d => filteredNames.has(d.name)), d => d.name);

const selectedNames = new Set(
  [state.slot1?.name, state.slot2?.name]
    .filter(Boolean)
    .map(name => name.trim().toLowerCase())
);
// ENTER
lines.enter()
  .append("path")
  .attr("class", "line")
  .attr("fill", "none")
  .attr("stroke-width", 1)
  .attr("d", path)
  .attr("stroke", d => clusterColorMap[d.cluster] || "#ccc")
  .attr("opacity", 0)  // Start hidden

  .on("mouseover", function(event, d) {
     if (!filteredNames.has(d.name)) return;
    const tooltip = d3.select("#tooltip");
    if (tooltip.empty()) {
      d3.select("body").append("div")
        .attr("id", "tooltip")
        .attr("class", "tooltip")
        .style("position", "absolute")
        .style("background", "#333")
        .style("color", "#fff")
        .style("padding", "6px 10px")
        .style("border-radius", "4px")
        .style("font-size", "12px")
        .style("pointer-events", "none");
    }
  
    d3.select("#tooltip")
      .style("display", "block")
      .html(`<b>${d.name}</b>`);
  })
  .on("mousemove", function(event) {
    d3.select("#tooltip")
      .style("left", (event.pageX + 10) + "px")
      .style("top", (event.pageY - 20) + "px");
  })
  .on("mouseout", function() {
    d3.select("#tooltip").style("display", "none");
  })  
  .transition()
  .duration(600)
  .attr("opacity", d => {
    const isSelected = (state.slot1?.name === d.name) || (state.slot2?.name === d.name);
    const matchesBar = state.selectedTypeBar &&
      (d.type_1 === state.selectedTypeBar || d.type_2 === state.selectedTypeBar);

    if (state.slot1 || state.slot2) return isSelected ? 1.0 : 0;

    if (state.selectedTypePair) {
      const matchPair =
        (d.type_1 === state.selectedTypePair.source && d.type_2 === state.selectedTypePair.target) ||
        (d.type_1 === state.selectedTypePair.target && d.type_2 === state.selectedTypePair.source);
      return matchPair ? 0.15 : 0.02;
    }
    if (state.filteredForHistogram) return matchBrush ? 1.0 : 0.01;
    if (state.selectedTypeBar) return matchesBar ? 1.0 : 0.01;


    return 0.8;
  });

// UPDATE
lines.transition()
  .duration(600)
  .attr("d", path)
  .attr("stroke", d => {
    const isSelected = (state.slot1?.name === d.name) || (state.slot2?.name === d.name);
    const matchType =
      !state.selectedTypePair ||
      (d.type_1 === state.selectedTypePair.source && d.type_2 === state.selectedTypePair.target) ||
      (d.type_1 === state.selectedTypePair.target && d.type_2 === state.selectedTypePair.source);
    if (isSelected) return clusterColorMap[d.cluster] || "#fff";
    return matchType ? (clusterColorMap[d.cluster] || "#999") : "#ccc";
  })
  .attr("stroke-width", d => ((state.slot1?.name === d.name) || (state.slot2?.name === d.name)) ? 3 : 1)
  .attr("opacity", d => {
    const isSelected = (state.slot1?.name === d.name) || (state.slot2?.name === d.name);
    const matchesBar = state.selectedTypeBar &&
      (d.type_1 === state.selectedTypeBar || d.type_2 === state.selectedTypeBar);

    if (state.slot1 || state.slot2) return isSelected ? 1.0 : 0.02;
    if (state.selectedTypePair) {
      const matchPair =
        (d.type_1 === state.selectedTypePair.source && d.type_2 === state.selectedTypePair.target) ||
        (d.type_1 === state.selectedTypePair.target && d.type_2 === state.selectedTypePair.source);
      return matchPair ? 0.15 : 0.02;
    }
    if (state.selectedTypeBar) return matchesBar ? 0.6 : 0.04;

    return 0.8;
  });

// EXIT
lines.exit()
  .transition()
  .duration(400)
  .attr("opacity", 0)
  .remove();


  svg.selectAll(".selected-glow").remove();
  svg.selectAll(".selected-line").remove();

  [state.slot1, state.slot2].forEach(p => {
    if (p) {
      const selected = data.find(d => d.name === p.name);
      if (selected) {
        const clusterColor = clusterColorMap[selected.cluster] || "#fff";
        svg.append("path")
          .datum(selected)
          .attr("class", "selected-glow")
          .attr("d", path)
          .attr("fill", "none")
          .attr("stroke", clusterColor)
          .attr("stroke-width", 8)
          .attr("stroke-opacity", 0.25)
          .lower();

        svg.append("path")
          .datum(selected)
          .attr("class", "selected-line")
          .attr("d", path)
          .attr("fill", "none")
          .attr("stroke", clusterColor)
          .attr("stroke-width", 3)
          .attr("stroke-opacity", 1.0)
          .raise();
      }
    }
  });

  lines.exit().remove();

  const axisGroups = svg.selectAll(".axis").data(dimensions, d => d);

  function createBrushY(dim) {
    return d3.brushY()
      .extent([[ -10, margin.top ], [ 10, height - margin.bottom ]])
      .on("brush", function (event) {
        const sel = event.selection;
        if (!sel) {
          delete state.axisBrushes[dim];
        } else {
          const [y0, y1] = sel;
          const scale = y[dim];
          const domainMin = scale.invert(y1);
          const domainMax = scale.invert(y0);
          state.axisBrushes[dim] = [domainMin, domainMax];
        }
  
        // Real-time visual feedback
        updatePCPOpacity(true);  // no transition during brush
      })
      .on("end", function (event) {
        const sel = event.selection;
        if (!sel) {
          delete state.axisBrushes[dim];
        } else {
          const [y0, y1] = sel;
          const scale = y[dim];
          const domainMin = scale.invert(y1);
          const domainMax = scale.invert(y0);
          state.axisBrushes[dim] = [domainMin, domainMax];
        }
      
        // 🔄 Always use transition when brush ends
        updatePCPOpacity(false);
      });
  }
  
  

  axisGroups.enter()
    .append("g")
    .attr("class", "axis")
    .merge(axisGroups)
    .attr("transform", d => `translate(${x(d)},0)`)
    .each(function (d) {
      const group = d3.select(this);
      const axis = d3.axisLeft(y[d]);
      group.call(axis);

      group.select(".axis-title").remove();

      group.append("text")
        .attr("class", "axis-title")
        .style("text-anchor", "middle")
        .attr("y", margin.top - 10)
        .attr("x", 0)
        .attr("fill", "white")
        .attr("font-size", "12px")
        .attr("cursor", "move")
        .text(d)
        .call(
          d3.drag()
          .on("start", function (event, dDragged) {
            d3.selectAll(".brush").each(function () {
              d3.brush().move(d3.select(this), null);  // Clears all active brushes
            });
          
            d3.select(this).raise().classed("active", true);
            dragged.startX = event.x;
          })
            .on("drag", function (event) {
              d3.select(this).attr("transform", `translate(${event.x}, 0)`);
            })
            .on("end", function (event, dDragged) {
              const xPos = event.x;
              const draggedDim = dDragged;
              const allDims = dimensions;

              const newOrder = allDims.filter(dim => dim !== draggedDim);
              const midpoints = newOrder.map((dim, i) => {
                const curr = x(dim);
                const next = (i + 1 < newOrder.length) ? x(newOrder[i + 1]) : x(dim) + 999;
                return { index: i, midpoint: (curr + next) / 2 };
              });

              const insertAt = midpoints.find(mp => xPos < mp.midpoint)?.index ?? newOrder.length;
              newOrder.splice(insertAt, 0, draggedDim);

              draw_pcp_plot(state.pcp_data, newOrder);
            })
        );

      if (!isNaN(data[0][d])) {
        let brushGroup = group.select(".brush");
        if (brushGroup.empty()) {
          brushGroup = group.append("g").attr("class", "brush");
          brushGroup.call(createBrushY(d));

          if (state.axisBrushes[d]) {
            const [min, max] = state.axisBrushes[d];
            const scale = y[d];
            const y1 = scale(min);
            const y2 = scale(max);
            brushGroup.call(d3.brushY().move, [y2, y1]);
          }
        }
      }
      group.on("click", () => {
        if (state.axisBrushes[d]) {
          delete state.axisBrushes[d];
          updatePCPOpacity(false);  // animate reset
          group.select(".brush").call(d3.brushY().clear);  // clear visual brush
        }
      });
      
    });

  axisGroups.exit().remove();
}

function updatePCPOpacity(immediate = false) {
  const filteredNames = new Set(state.pcp_data
    .filter(d => {
      const passesBrush = Object.entries(state.axisBrushes).every(([key, [min, max]]) => {
        const val = d[key];
        return val >= min && val <= max;
      });
      const passesType = !state.selectedTypeBar || d.type_1 === state.selectedTypeBar;
      return passesBrush && passesType;
    })
    .map(d => d.name)
  );

  const svg = d3.select("#pcpPlot");
  const lines = svg.selectAll(".line");

  const transition = immediate ? lines : lines.transition().duration(1000);

  transition.attr("opacity", d => {
    const isSelected = (state.slot1?.name === d.name) || (state.slot2?.name === d.name);
    const matchesBar = state.selectedTypeBar &&
      (d.type_1 === state.selectedTypeBar || d.type_2 === state.selectedTypeBar);
    const matchBrush = filteredNames.has(d.name);

    if (state.slot1 || state.slot2) return isSelected ? 1.0 : 0.02;
    if (state.selectedTypePair) {
      const matchPair =
        (d.type_1 === state.selectedTypePair.source && d.type_2 === state.selectedTypePair.target) ||
        (d.type_1 === state.selectedTypePair.target && d.type_2 === state.selectedTypePair.source);
      return matchPair ? 0.15 : 0.02;
    }
    if (state.selectedTypeBar) return matchesBar ? 0.6 : 0.04;

    return matchBrush ? 0.8 : 0.02;
  });

  // 🔄 Animate "selected" overlays too
  svg.selectAll(".selected-glow, .selected-line")
    .transition()
    .duration(immediate ? 0 : 1000)
    .attr("opacity", d => {
      if (!d) return 0;
      return filteredNames.has(d.name) ? 1.0 : 0.0;
    });
}


function update_pcp_axis_order() {
  // do not update if no data or no variables have been clicked
  if (!state.pcp_data || state.variableClickOrder.length === 0) return;

  // get all axis names except name and cluster
  const allDims = Object.keys(state.pcp_data[0]).filter(d => d !== "name" && d !== "cluster");
  // find remaining dimensions not yet clicked
  const remaining = allDims.filter(d => !state.variableClickOrder.includes(d));
  // build final axis order: clicked dimensions first, then the rest
  const finalOrder = [...state.variableClickOrder, ...remaining];

  //redraw PCP with new axis order
  draw_pcp_plot(state.pcp_data, finalOrder);

}

function resetAxisOrder() {
  // clear the clicked variable order
  state.variableClickOrder = [];
  // redraw PCP with default axis order
  draw_pcp_plot(state.pcp_data);
  // reset the variable MDS plot highlighting
}



function drawStatScatterPlot(data) {
  const svg = d3.select("#scatterPlot");
  svg.selectAll("*").remove();

  const margin = { top: 20, right: 20, bottom: 40, left: 50 };
  const width = +svg.attr("width") - margin.left - margin.right;
  const height = +svg.attr("height") - margin.top - margin.bottom;

  const xStat = d3.select("#x-stat-select").property("value");
  const yStat = d3.select("#y-stat-select").property("value");

  const xScale = d3.scaleLinear()
    .domain(d3.extent(data, d => +d[xStat])).nice()
    .range([0, width]);

  const yScale = d3.scaleLinear()
    .domain(d3.extent(data, d => +d[yStat])).nice()
    .range([height, 0]);

  // Add legend for cluster colors
  const legend = svg.append("g")
  .attr("class", "cluster-legend")
  .attr("transform", `translate(${width + 10}, ${margin.top})`);



Object.entries(clusterColorMap).forEach(([cluster, color], i) => {
const yOffset = i * 20;

legend.append("circle")
  .attr("cx", 0)
  .attr("cy", yOffset)
  .attr("r", 5)
  .attr("fill", color)
  .attr("opacity", 0.8);

legend.append("text")
  .attr("x", 10)
  .attr("y", yOffset + 4)
  .text(`Cluster ${cluster}`)
  .attr("fill", "#f0f0f0")
  .attr("font-size", "11px");
});

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  svg.append("defs").append("clipPath")
    .attr("id", "clip")
    .append("rect")
    .attr("width", width)
    .attr("height", height);

  const chartArea = g.append("g").attr("clip-path", "url(#clip)");
  const tooltip = d3.select("#tooltip");

  function isSelected(name) {
    const lower = name.trim().toLowerCase();
    return (state.slot1?.name?.trim().toLowerCase() === lower || state.slot2?.name?.trim().toLowerCase() === lower);
  }

  function updatePoints(xScale, yScale) {
    const dots = chartArea.selectAll("circle")
      .data(data, d => d.name);

    dots.enter().append("circle")
      .attr("r", 4)
      .merge(dots)
      .attr("cx", d => xScale(+d[xStat]))
      .attr("cy", d => yScale(+d[yStat]))
      .attr("fill", d => clusterColorMap[d.cluster] || "#ccc")
      .attr("opacity", 0.8)
      .attr("stroke-width", d => isSelected(d.name) ? 2 : 0)
      .attr("stroke", d => isSelected(d.name) ? "#fff" : "none")
      .attr("r", d => isSelected(d.name) ? 6 : 4)
      .on("mouseover", (event, d) => {
        tooltip.style("display", "block").html(
          `<b>${d.name}</b><br>${xStat}: ${d[xStat]}<br>${yStat}: ${d[yStat]}`
        );
      })
      .on("mousemove", event => {
        tooltip
          .style("left", (event.pageX + 10) + "px")
          .style("top", (event.pageY - 20) + "px");
      })
      .on("mouseout", () => tooltip.style("display", "none"))
      .on("click", (event, d) => {
        const name = d.name.trim();
        const lowerName = name.toLowerCase();

        const isSlot1 = state.slot1?.name?.trim().toLowerCase() === lowerName;
        const isSlot2 = state.slot2?.name?.trim().toLowerCase() === lowerName;

        if (isSlot1) {
          state.slot1 = null;
        } else if (isSlot2) {
          state.slot2 = null;
        } else if (!state.slot1) {
          state.slot1 = d;
        } else if (!state.slot2) {
          state.slot2 = d;
        } else {
          return;
        }

        // Build selectedPokemon
        selectedPokemon.length = 0;
        [state.slot1, state.slot2].forEach(p => {
          if (p) {
            const radar = radarDataset[p.name.trim().toLowerCase()];
            const pcp = state.pcp_data.find(q => q.name.trim().toLowerCase() === p.name.trim().toLowerCase());
            if (radar && pcp) {
              const enriched = { ...radar };
              ["hp", "attack", "defense", "sp_attack", "sp_defense", "speed", "catch_rate", "total_points"].forEach(stat => {
                enriched[stat] = pcp[stat];
              });
              selectedPokemon.push(enriched);
            }
          }
        });

        if (selectedPokemon.length === 2) {
          drawRadarPlot(selectedPokemon[0], selectedPokemon[1]);
        } else if (selectedPokemon.length === 1) {
          drawRadarPlot(selectedPokemon[0], selectedPokemon[0]);
        } else {
          const defaults = ["bulbasaur", "charmander"];
          const defaultPokemon = defaults.map(name => {
            const radar = radarDataset[name];
            const pcp = state.pcp_data.find(p => p.name.trim().toLowerCase() === name);
            const enriched = { ...radar };
            ["hp", "attack", "defense", "sp_attack", "sp_defense", "speed", "catch_rate", "total_points"].forEach(stat => {
              enriched[stat] = pcp[stat];
            });
            return enriched;
          });
          drawRadarPlot(defaultPokemon[0], defaultPokemon[1]);
        }

        draw_pcp_plot(state.pcp_data);
        updatePoints(xScale, yScale);
        
      });

    dots.exit().remove();
  }

  updatePoints(xScale, yScale);

  const xAxis = g.append("g")
    .attr("transform", `translate(0, ${height})`)
    .call(d3.axisBottom(xScale));
  xAxis.selectAll("text").attr("fill", "#f0f0f0");
  xAxis.selectAll("line,path").attr("stroke", "#888");

  const yAxis = g.append("g").call(d3.axisLeft(yScale));
  yAxis.selectAll("text").attr("fill", "#f0f0f0");
  yAxis.selectAll("line,path").attr("stroke", "#888");

  svg.append("text")
    .attr("x", margin.left + width / 2)
    .attr("y", height + margin.top + 35)
    .attr("text-anchor", "middle")
    .attr("fill", "#f0f0f0")
    .text(xStat);

  svg.append("text")
    .attr("transform", `rotate(-90)`)
    .attr("x", -(margin.top + height / 2))
    .attr("y", margin.left - 40)
    .attr("text-anchor", "middle")
    .attr("fill", "#f0f0f0")
    .text(yStat);

  const zoom = d3.zoom()
    .scaleExtent([0.5, 20])
    .extent([[0, 0], [width, height]])
    .translateExtent([[0, 0], [width, height]])
    .on("zoom", (event) => {
      const newX = event.transform.rescaleX(xScale);
      const newY = event.transform.rescaleY(yScale);
      xAxis.call(d3.axisBottom(newX));
      yAxis.call(d3.axisLeft(newY));
      xAxis.selectAll("text").attr("fill", "#f0f0f0");
      yAxis.selectAll("text").attr("fill", "#f0f0f0");
      updatePoints(newX, newY);
    });

  svg.call(zoom);
}

function drawViolinPlot(data, shouldTransition = false) {
  const svg = d3.select("#violinPlot");
  svg.selectAll("*").remove();

  const margin = { top: 20, right: 40, bottom: 40, left: 60 };
  const width = +svg.attr("width") - margin.left - margin.right;
  const height = +svg.attr("height") - margin.top - margin.bottom;

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // 🔄 Sort types by average catch rate
  const avgByType = d3.rollups(
    data,
    v => d3.mean(v, d => +d.catch_rate),
    d => d.type_1
  ).sort((a, b) => d3.ascending(a[1], b[1])); // easiest to hardest

  const types = avgByType.map(d => d[0]);

  const y = d3.scaleBand().domain(types).range([0, height]).padding(0.1);
  const x = d3.scaleLinear().domain([0, 255]).range([0, width]);

  const catchRates = avgByType.map(d => d[1]);
  const minAvg = d3.min(catchRates);
  const maxAvg = d3.max(catchRates);

  const redScale = d3.scaleLinear()
  .domain([0, types.length - 1])
  .range(["#E64A33", "#ffffff"]);


  g.append("g").call(d3.axisLeft(y));
  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x));

  g.append("text")
  .attr("x", width / 2)
  .attr("y", height + margin.bottom - 2)
  .attr("text-anchor", "middle")
  .attr("fill", "#f0f0f0")
  .style("font-size", "12px")
  .text("Catch Rate");


  const kde = kernelDensityEstimator(kernelEpanechnikov(7), x.ticks(30));

  types.forEach((type, i) => {
    const values = data.filter(d => d.type_1 === type).map(d => +d.catch_rate);
    const density = kde(values);
    const avgCatch = d3.mean(values);

    const maxDensity = d3.max(density, d => d[1]);
    const scaleY = d3.scaleLinear().range([0, y.bandwidth() / 2]).domain([0, maxDensity]);

    const group = g.append("g").attr("transform", `translate(0,${y(type) + y.bandwidth() / 2})`);

    const fullPath = density.map(d => [x(d[0]), -scaleY(d[1])])
      .concat(density.slice().reverse().map(d => [x(d[0]), scaleY(d[1])]));

    const violinPath = group.append("path")
      .datum(fullPath)
      .attr("class", "violin-path")
      .attr("fill", redScale(i))
      .attr("stroke", "#333")
      .attr("opacity", 1.0)
      .on("click", function () {
        const wasSelected = state.selectedTypeBar === type;
      
        // Toggle
        state.violinBrushType = wasSelected ? null : type;
        state.selectedTypeBar = wasSelected ? null : type;
        state.filteredForHistogram = !wasSelected;
      
        // Style update
        d3.selectAll(".violin-path")
        .transition().duration(300)
        .attr("stroke-width", 1.5)
        .attr("opacity", state.selectedTypeBar ? 0.4 : 1.0);
    
        if (!wasSelected) {
          d3.select(this)
            .transition().duration(300)
            .attr("stroke-width", 3)
            .attr("opacity", 1.0);
        }
        const pcpData = state.filteredForHistogram
        ? state.pcp_data.filter(d => d.type_1 === type)
        : state.pcp_data;
    
      
        const currentStat = d3.select("#histogram-stat-select").property("value");
        const histData = state.filteredForHistogram
          ? state.pcp_data.filter(d => d.type_1 === type)
          : state.pcp_data;
        
        if (!state.filteredForHistogram && histogramBrushGroup) {
          histogramBrushGroup.call(histogramBrush.move, null);
        }
        // Just update histogram
        drawStatHistogram(histData, currentStat);
        drawStatScatterPlot(histData);
        // Just update line opacities
        updatePCPOpacity(false);
      });
      
      
      const violinLine = d3.line()
        .curve(d3.curveBasis)
        .x(d => d[0])
        .y(d => d[1]);

      if (shouldTransition) {
        violinPath.datum(fullPath)
          .transition()
          .duration(800)
          .attr("d", violinLine);
      } else {
        violinPath.datum(fullPath)
          .attr("d", violinLine);
      }

    
  });
  

  const legendSvg = d3.select("#violinPlot").append("g")
    .attr("transform", `translate(${width - 120}, 10)`);

  const defs = svg.append("defs");
  const gradientId = "catchGradient";

  const gradient = defs.append("linearGradient")
    .attr("id", gradientId)
    .attr("x1", "0%").attr("x2", "100%")
    .attr("y1", "0%").attr("y2", "0%");

  gradient.append("stop").attr("offset", "0%").attr("stop-color", "#E64A33");
  gradient.append("stop").attr("offset", "100%").attr("stop-color", "#FFDAD2");

  legendSvg.append("rect")
    .attr("width", 100)
    .attr("height", 10)
    .attr("fill", `url(#${gradientId})`);

  legendSvg.append("text").attr("x", 0).attr("y", 20).text("Harder").attr("fill", "#fff").attr("font-size", 10);
  legendSvg.append("text").attr("x", 80).attr("y", 20).text("Easier").attr("fill", "#fff").attr("font-size", 10);

  function kernelDensityEstimator(kernel, X) {
    return function (V) {
      return X.map(x => [x, d3.mean(V, v => kernel(x - v))]);
    };
  }

  function kernelEpanechnikov(k) {
    return v => Math.abs(v /= k) <= 1 ? 0.75 * (1 - v * v) / k : 0;
  }
}


function drawStatHistogram(data, selectedStat = "total_points") {
  const svg = d3.select("#statHistogram");
  svg.selectAll("*").remove();

  const margin = { top: 20, right: 20, bottom: 35, left: 50 };
  const width = +svg.attr("width") - margin.left - margin.right;
  const height = +svg.attr("height") - margin.top - margin.bottom;

  const g = svg.append("g")
             .attr("transform", `translate(${margin.left},${margin.top})`);

// 👇 NEW: background catcher to clear the brush on click
g.append("rect")
 .attr("class", "hist-bg")
 .attr("x", 0)
 .attr("y", 0)
 .attr("width",  width)
 .attr("height", height)
 .style("fill", "none")          // invisible
 .style("pointer-events", "all") // but still gets the click
 .on("click", () => {
  if (histogramBrushGroup) {
    histogramBrushGroup.call(histogramBrush.move, null); // clear box

    // ✅ Reset brushes
    state.axisBrushes = {};

    // ✅ Reset PCP to full data and default axis order
    draw_pcp_plot(state.pcp_data, state.axisOrder || null);

    // ✅ Also reset scatter and violin
    drawStatScatterPlot(state.pcp_data);
    drawViolinPlot(state.pcp_data, true);
  }
});

  const values = data.map(d => +d[selectedStat]);
  const x = d3.scaleLinear().domain(d3.extent(values)).nice().range([0, width]);
  const histogram = d3.bin().domain(x.domain()).thresholds(20)(values);
  const y = d3.scaleLinear().domain([0, d3.max(histogram, d => d.length)]).nice().range([height, 0]);

  // 🔻 Histogram Color Legend
const legendWidth = 120;
const legendHeight = 10;

const defs = svg.append("defs");
const gradientId = "histogramGradient";

const gradient = defs.append("linearGradient")
  .attr("id", gradientId)
  .attr("x1", "0%").attr("x2", "100%")
  .attr("y1", "0%").attr("y2", "0%");

gradient.append("stop")
  .attr("offset", "0%")
  .attr("stop-color", "#ffffff"); // light end (low count)

gradient.append("stop")
  .attr("offset", "100%")
  .attr("stop-color", "#E64A33"); // dark red (high count)

  const legendX = width - legendWidth - 10;
  const legendY = -1; 

svg.append("rect")
  .attr("x", margin.left + legendX)
  .attr("y", legendY)
  .attr("width", legendWidth)
  .attr("height", legendHeight)
  .style("fill", `url(#${gradientId})`);

svg.append("text")
  .attr("x", margin.left + legendX)
  .attr("y", legendY + 20)
  .attr("fill", "#f0f0f0")
  .attr("font-size", "10px")
  .text("Low");

svg.append("text")
  .attr("x", margin.left + legendX + legendWidth)
  .attr("y", legendY + 20)
  .attr("fill", "#f0f0f0")
  .attr("font-size", "10px")
  .attr("text-anchor", "end")
  .text("High");

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x));
  g.append("g").call(d3.axisLeft(y));

  svg.append("text")
    .attr("x", margin.left + width / 2)
    .attr("y", height + margin.top + 30)
    .attr("text-anchor", "middle")
    .attr("fill", "#f0f0f0")
    .style("font-size", "12px")
    .text(selectedStat.replace("_", " "));

  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -(margin.top + height / 2))
    .attr("y", 15)
    .attr("text-anchor", "middle")
    .attr("fill", "#f0f0f0")
    .style("font-size", "12px")
    .text("frequencies");

  const redScale = d3.scaleLinear()
    .domain([0, d3.max(histogram, d => d.length)])
    .range(["#ffffff", "#E64A33"]);

  let tooltip = d3.select("#tooltip");
  if (tooltip.empty()) {
    tooltip = d3.select("body").append("div")
      .attr("id", "tooltip")
      .attr("class", "tooltip")
      .style("position", "absolute")
      .style("background", "#333")
      .style("color", "#fff")
      .style("padding", "6px 10px")
      .style("border-radius", "4px")
      .style("font-size", "12px")
      .style("pointer-events", "none")
      .style("display", "none");
  }

  const bars = g.selectAll(".bar")
    .data(histogram, d => d.x0);

  bars.exit().select("rect").transition().duration(300).attr("y", height).attr("height", 0).remove();
  bars.exit().remove();

  const barsEnter = bars.enter().append("g").attr("class", "bar");

  barsEnter.append("rect")
    .attr("x", d => x(d.x0))
    .attr("width", d => Math.max(0, x(d.x1) - x(d.x0)))
    .attr("y", height)
    .attr("height", 0)
    .attr("fill", d => redScale(d.length))
    .merge(bars.select("rect"))
    .on("mouseover", (event, d) => {
      tooltip.style("display", "block").html(`<b>${selectedStat.replace("_", " ")}</b><br>Range: ${Math.round(d.x0)} – ${Math.round(d.x1)}<br>Count: ${d.length}`);
    })
    .on("mousemove", (event) => {
      tooltip.style("left", (event.pageX + 12) + "px").style("top", (event.pageY - 24) + "px");
    })
    .on("mouseout", () => tooltip.style("display", "none"))
    .transition().duration(600)
    .attr("y", d => y(d.length))
    .attr("height", d => height - y(d.length));

  bars.select("rect")
    .transition().duration(600)
    .attr("x", d => x(d.x0))
    .attr("width", d => Math.max(0, x(d.x1) - x(d.x0)))
    .attr("y", d => y(d.length))
    .attr("height", d => height - y(d.length))
    .attr("fill", d => redScale(d.length))
    .on("mouseover", (event, d) => {
      tooltip.style("display", "block").html(`<b>${selectedStat.replace("_", " ")}</b><br>Range: ${Math.round(d.x0)} – ${Math.round(d.x1)}<br>Count: ${d.length}`);
    })
    .on("mousemove", (event) => {
      tooltip.style("left", (event.pageX + 12) + "px").style("top", (event.pageY - 24) + "px");
    })
    .on("mouseout", () => tooltip.style("display", "none"));

  // ✅ Define and store the brush
  histogramBrush = d3.brushX()
    .extent([[0, 0], [width, height]])
    .on("end", function (event) {
      const sel = event.selection;
      if (!sel) {
        const dataToUse = state.filteredForHistogram && state.selectedTypeBar
          ? state.pcp_data.filter(d => d.type_1 === state.selectedTypeBar)
          : state.pcp_data;
      
        drawStatScatterPlot(dataToUse);
        draw_pcp_plot(state.pcp_data, state.axisOrder || null);
        drawViolinPlot(state.pcp_data, true);
        return;
      }
      
      const [x0, x1] = sel.map(x.invert);
      const filtered = state.pcp_data.filter(d => d[selectedStat] >= x0 && d[selectedStat] <= x1);
      drawStatScatterPlot(filtered);
      draw_pcp_plot(filtered);
      drawViolinPlot(filtered, true);
    })
    .on("start", function (event) {
      if (event.sourceEvent && event.sourceEvent.type === "dblclick") {
        d3.select(this).call(histogramBrush.move, null);
      }
    });

  histogramBrushGroup = g.append("g")
    .attr("class", "brush")
    .style("pointer-events", "all")
    .call(histogramBrush);
}
