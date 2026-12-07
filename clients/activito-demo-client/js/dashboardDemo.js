document.addEventListener("DOMContentLoaded", () => {
  const activities = window.ACTIVITIES_DATA || [];

  if (!activities.length) {
    console.error("No preset activity data found.");
    return;
  }

  // ==========================================
  // DAILY ACTIVITO
  // ==========================================

  const daily = activities[0];

  const heroImg = document.getElementById("dailyHeroImg");
  const dailyName = document.getElementById("dailyName");
  const dailyRating = document.getElementById("dailyRating");
  const dailyDistance = document.getElementById("dailyDistance");
  const dailyWhy = document.getElementById("dailyWhy");
  const dailyTags = document.getElementById("dailyTags");

  if (heroImg) {
    heroImg.src = daily.image;
    heroImg.alt = daily.name;
  }

  if (dailyName) {
    dailyName.textContent = daily.name;
  }

  if (dailyRating) {
    dailyRating.textContent = `⭐ ${daily.rating}`;
  }

  if (dailyDistance) {
    dailyDistance.textContent = daily.distance;
  }

  if (dailyWhy) {
    dailyWhy.textContent = daily.whyActivito;
  }

  if (dailyTags) {
    dailyTags.innerHTML = daily.tags
      .map(
        (tag) => `
          <span class="px-3 py-1 rounded-full text-xs font-bold bg-purple-500 text-white">
            ${tag}
          </span>
        `,
      )
      .join("");
  }

  // ==========================================
  // ACTIVITY GRID
  // ==========================================

  const grid = document.getElementById("activityGrid");

  if (grid) {
    grid.innerHTML = "";

    activities.slice(0, 8).forEach((activity) => {
      const card = document.createElement("div");

      card.className =
        "rounded-3xl overflow-hidden bg-white/5 border border-white/10 shadow-lg";

      card.innerHTML = `
        <div class="h-44 overflow-hidden">
          <img
            src="${activity.image}"
            alt="${activity.name}"
            class="w-full h-full object-cover"
          />
        </div>

        <div class="p-4">
          <div class="flex gap-2 mb-2">
            ${activity.tags
              .map(
                (tag) => `
                  <span class="text-xs px-2 py-1 rounded-full bg-purple-500/30 text-purple-200">
                    ${tag}
                  </span>
                `,
              )
              .join("")}
          </div>

          <h3 class="font-bold text-white text-lg">
            ${activity.name}
          </h3>

          <p class="text-white/60 text-sm mt-1">
            ⭐ ${activity.rating}
            · ${activity.price}
            · ${activity.distance}
          </p>

          <p class="text-white/50 text-xs mt-2">
            ${activity.address}
          </p>
        </div>
      `;

      grid.appendChild(card);
    });
  }

  // ==========================================
  // SIMPLE STATS
  // ==========================================

  const near = document.getElementById("statSpotsNear");
  const topMatch = document.getElementById("statTopMatch");

  if (near) {
    near.textContent = activities.length;
  }

  if (topMatch) {
    topMatch.textContent = daily.name;
  }

  console.log(`Loaded ${activities.length} preset Activito activities.`);
});
