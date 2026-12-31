import pool from "./db";
import bcrypt from "bcryptjs";

async function seed() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed: this would erase production data");
  }
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    console.log("🌱 Seeding database...\n");

    // ─── Clear existing data (order matters for FK constraints) ───────────────
    await client.query(`
      TRUNCATE TABLE
        audit_logs, notifications, password_reset_tokens, daily_reports,
        incident_timeline, tour_participants, report_files, expenses, budgets,
        attendance, incidents, safety_protocols,
        itineraries, checkpoints, routes,
        announcements, places, cities, states,
        tours, users
      RESTART IDENTITY CASCADE
    `);
    console.log("✓ Cleared existing data");

    // ─── Users ────────────────────────────────────────────────────────────────
    const passwordHash = await bcrypt.hash("password123", 10);

    const usersResult = await client.query(
      `INSERT INTO users (email, password_hash, name, role) VALUES
        ('admin@toursync.com',   $1, 'Alice Admin',    'admin'),
        ('admin2@toursync.com',  $1, 'Bob Manager',    'admin'),
        ('guide1@toursync.com',  $1, 'Rajesh Kumar',   'guide'),
        ('guide2@toursync.com',  $1, 'Priya Sharma',   'guide'),
        ('guide3@toursync.com',  $1, 'Arjun Mehta',    'guide'),
        ('tourist1@toursync.com',$1, 'John Doe',       'tourist'),
        ('tourist2@toursync.com',$1, 'Jane Smith',     'tourist'),
        ('tourist3@toursync.com',$1, 'Carlos Rivera',  'tourist'),
        ('tourist4@toursync.com',$1, 'Mei Chen',       'tourist'),
        ('tourist5@toursync.com',$1, 'Sara Johnson',   'tourist')
      RETURNING id, email, role`,
      [passwordHash]
    );
    const users = usersResult.rows;
    const [admin1, , guide1, guide2, guide3, tourist1, tourist2, tourist3, tourist4, tourist5] =
      users;
    console.log(`✓ Created ${users.length} users`);

    // ─── States ───────────────────────────────────────────────────────────────
    const statesResult = await client.query(
      `INSERT INTO states (name, code) VALUES
        ('Gujarat',          'GJ'),
        ('Rajasthan',        'RJ'),
        ('Maharashtra',      'MH'),
        ('Kerala',           'KL'),
        ('Himachal Pradesh', 'HP')
      RETURNING id, name`
    );
    const [gujarat, rajasthan, maharashtra, kerala, himachal] = statesResult.rows;
    console.log(`✓ Created ${statesResult.rows.length} states`);

    // ─── Cities ───────────────────────────────────────────────────────────────
    const citiesResult = await client.query(
      `INSERT INTO cities (name, state_id) VALUES
        ('Ahmedabad',  $1),
        ('Surat',      $1),
        ('Jaipur',     $2),
        ('Udaipur',    $2),
        ('Mumbai',     $3),
        ('Pune',       $3),
        ('Kochi',      $4),
        ('Munnar',     $4),
        ('Shimla',     $5),
        ('Manali',     $5),
        ('Gandhinagar',$1),
        ('Jodhpur',    $2)
      RETURNING id, name`,
      [gujarat.id, rajasthan.id, maharashtra.id, kerala.id, himachal.id]
    );
    const [ahmedabad, , jaipur, udaipur, mumbai, , kochi, munnar, shimla, manali] =
      citiesResult.rows;
    console.log(`✓ Created ${citiesResult.rows.length} cities`);

    // ─── Places ───────────────────────────────────────────────────────────────
    const placesResult = await client.query(
      `INSERT INTO places (name, city_id, latitude, longitude, description, category) VALUES
        ('Sabarmati Ashram',      $1, 23.0607, 72.5804, 'Historic ashram of Mahatma Gandhi',         'HISTORICAL'),
        ('Akshardham Temple',     $1, 23.0225, 72.5870, 'Magnificent Hindu temple complex',           'RELIGIOUS'),
        ('Hawa Mahal',            $2, 26.9239, 75.8267, 'Palace of Winds — iconic Jaipur landmark',  'HISTORICAL'),
        ('Amber Fort',            $2, 26.9855, 75.8513, 'Majestic hill fort overlooking Jaipur',     'HISTORICAL'),
        ('Lake Pichola',          $3, 24.5764, 73.6822, 'Scenic lake in the heart of Udaipur',       'NATURAL'),
        ('City Palace Udaipur',   $3, 24.5764, 73.6876, 'Royal palace on the banks of Lake Pichola', 'HISTORICAL'),
        ('Gateway of India',      $4, 18.9220, 72.8347, 'Iconic monument overlooking the Arabian Sea','HISTORICAL'),
        ('Marine Drive',          $4, 18.9438, 72.8231, 'Scenic promenade along Mumbai coastline',   'ENTERTAINMENT'),
        ('Fort Kochi',            $5, 9.9668,  76.2430, 'Historic colonial area in Kochi',           'HISTORICAL'),
        ('Chinese Fishing Nets',  $5, 9.9677,  76.2417, 'Traditional cantilevered fishing nets',     'CULTURAL'),
        ('Eravikulam NP',         $6, 10.1667, 77.0833, 'National park home to Nilgiri Tahr',        'NATURAL'),
        ('Tea Gardens Munnar',    $6, 10.0892, 77.0595, 'Lush green tea plantations',                'NATURAL'),
        ('The Ridge Shimla',      $7, 31.1048, 77.1734, 'Open space in the heart of Shimla',         'ENTERTAINMENT'),
        ('Rohtang Pass',          $8, 32.3686, 77.2375, 'High mountain pass near Manali',            'NATURAL'),
        ('Solang Valley',         $8, 32.3235, 77.1538, 'Beautiful valley for adventure sports',     'NATURAL')
      RETURNING id, name`,
      [ahmedabad.id, jaipur.id, udaipur.id, mumbai.id, kochi.id, munnar.id, shimla.id, manali.id]
    );
    console.log(`✓ Created ${placesResult.rows.length} places`);

    // ─── Tours ────────────────────────────────────────────────────────────────
    // Dates are relative to today, so there is always one tour running and several upcoming.
    const tourData: [
      string,
      string,
      number,
      number,
      string,
      string,
      number | null,
      number,
      number,
    ][] = [
      // name, description, start, end, destination, status, guide, budget, headcount
      [
        "Golden Triangle Tour",
        "Delhi, Agra and Jaipur: India's classic triangle",
        20,
        29,
        "Jaipur",
        "planned",
        guide1.id,
        14400,
        12,
      ],
      [
        "Gujarat Heritage Tour",
        "The culture and heritage of Gujarat",
        35,
        42,
        "Ahmedabad",
        "planned",
        guide2.id,
        7600,
        8,
      ],
      [
        "Kerala Backwaters",
        "A quiet houseboat journey through the backwaters",
        50,
        57,
        "Kochi",
        "planned",
        guide1.id,
        16500,
        15,
      ],
      [
        "Rajasthan Royal Tour",
        "Palaces and forts of royal Rajasthan",
        60,
        68,
        "Udaipur",
        "planned",
        guide2.id,
        13500,
        10,
      ],
      [
        "Himachal Adventure",
        "Trekking and adventure sports in the Himalayas",
        90,
        99,
        "Manali",
        "draft",
        guide3.id,
        9000,
        6,
      ],
      [
        "Mumbai City Tour",
        "A fast-paced tour of Mumbai's landmarks",
        -2,
        3,
        "Mumbai",
        "ongoing",
        guide1.id,
        16000,
        20,
      ],
      [
        "Munnar Tea Tour",
        "Tea gardens and misty hills",
        -60,
        -55,
        "Munnar",
        "completed",
        guide2.id,
        9800,
        14,
      ],
      [
        "Shimla Winter Escape",
        "Hill station tour with snow activities",
        -40,
        -32,
        "Shimla",
        "completed",
        guide3.id,
        8100,
        9,
      ],
      [
        "Udaipur Lake Festival",
        "Timed to coincide with the Lake Festival",
        120,
        126,
        "Udaipur",
        "draft",
        null,
        6300,
        6,
      ],
      [
        "South India Circuit",
        "Chennai, Mysore and Ooty",
        15,
        25,
        "Chennai",
        "cancelled",
        guide2.id,
        16000,
        10,
      ],
    ];
    const tours: { id: number }[] = [];
    for (const [
      name,
      description,
      start,
      end,
      destination,
      status,
      guide,
      budget,
      people,
    ] of tourData) {
      const fee = status === "draft" ? null : (budget / people).toFixed(2);
      const { rows } = await client.query(
        `INSERT INTO tours (name, description, start_date, end_date, destination, status, assigned_leader_id,
           planned_participants, max_participants, price, created_by, published_at)
         VALUES ($1, $2, CURRENT_DATE + $3::int, CURRENT_DATE + $4::int, $5, $6::varchar, $7, $8, $9, $10, $11,
           CASE WHEN $6::varchar = 'draft' THEN NULL ELSE CURRENT_TIMESTAMP END)
         RETURNING id`,
        [
          name,
          description,
          start,
          end,
          destination,
          status,
          guide,
          people,
          people + 2,
          fee,
          admin1.id,
        ]
      );
      tours.push(rows[0]);
      await client.query(
        "INSERT INTO budgets (tour_id, total_amount, per_participant_fee, currency) VALUES ($1, $2, $3, 'USD')",
        [rows[0].id, budget, fee ?? 0]
      );
    }
    const [golden, gujarat2, keralaTour, , himachalTour, mumbaiTour, munnarTour, shimlaTour] =
      tours;
    console.log(`✓ Created ${tours.length} tours with budgets`);

    // ─── Participants ─────────────────────────────────────────────────────────
    const everyone = [tourist1, tourist2, tourist3, tourist4, tourist5];
    const enrolments: [{ id: number }, { id: number }[]][] = [
      [golden, [tourist1, tourist2]],
      [gujarat2, [tourist3]],
      [mumbaiTour, everyone],
      [munnarTour, [tourist1, tourist2, tourist3, tourist4]],
      [shimlaTour, [tourist1, tourist2]],
    ];
    for (const [tour, people] of enrolments) {
      for (const person of people) {
        await client.query("INSERT INTO tour_participants (tour_id, user_id) VALUES ($1, $2)", [
          tour.id,
          person.id,
        ]);
      }
    }
    console.log("✓ Enrolled participants");

    // ─── Checkpoints & itinerary ──────────────────────────────────────────────
    const checkpoints: [{ id: number }, [string, number, number][]][] = [
      [
        golden,
        [
          ["Hawa Mahal", 26.9239, 75.8267],
          ["Amber Fort", 26.9855, 75.8513],
        ],
      ],
      [
        mumbaiTour,
        [
          ["Gateway of India", 18.922, 72.8347],
          ["Marine Drive", 18.9438, 72.8231],
        ],
      ],
    ];
    for (const [tour, stops] of checkpoints) {
      const route = await client.query(
        "INSERT INTO routes (tour_id, name) VALUES ($1, 'Main route') RETURNING id",
        [tour.id]
      );
      for (const [index, [name, latitude, longitude]] of stops.entries()) {
        await client.query(
          `INSERT INTO checkpoints (route_id, name, latitude, longitude, sequence_order)
           VALUES ($1, $2, $3, $4, $5)`,
          [route.rows[0].id, name, latitude, longitude, index + 1]
        );
      }
    }
    const itinerary: [{ id: number }, number, string, string, string, string][] = [
      [
        golden,
        20,
        "Arrival and welcome dinner",
        "Meet the group at the hotel lobby",
        "18:00",
        "21:00",
      ],
      [golden, 21, "Hawa Mahal", "Morning visit to the Palace of Winds", "09:00", "12:00"],
      [golden, 22, "Amber Fort", "Fort walk with a local historian", "08:30", "13:00"],
      [mumbaiTour, -2, "Gateway of India", "Meet at the main arch", "09:00", "11:30"],
      [mumbaiTour, 0, "Marine Drive walk", "Evening walk along the promenade", "17:00", "19:00"],
      [mumbaiTour, 1, "Street food evening", "Tasting tour with the guide", "18:00", "21:00"],
    ];
    for (const [tour, day, title, description, start, end] of itinerary) {
      await client.query(
        `INSERT INTO itineraries (tour_id, date, title, description, start_time, end_time)
         VALUES ($1, CURRENT_DATE + $2::int, $3, $4, $5, $6)`,
        [tour.id, day, title, description, start, end]
      );
    }
    console.log("✓ Created checkpoints and itineraries");

    // ─── Announcements ────────────────────────────────────────────────────────
    const announcements: [{ id: number }, number, string, string][] = [
      [
        golden,
        guide1.id,
        "Welcome aboard",
        "Please carry a valid ID and comfortable walking shoes.",
      ],
      [
        gujarat2,
        guide2.id,
        "Pre-tour briefing",
        "The briefing is at 6 PM in the hotel lobby the day before we leave.",
      ],
      [keralaTour, guide1.id, "Houseboat rules", "Life jackets must be worn on deck at all times."],
      [mumbaiTour, guide1.id, "Meeting point", "Meet at the hotel entrance at 9 AM sharp."],
      [
        mumbaiTour,
        guide1.id,
        "Marine Drive moved to evening",
        "Today's walk starts at 5 PM because of the heat.",
      ],
      [munnarTour, guide2.id, "Thank you", "Thank you for joining us in Munnar!"],
    ];
    for (const [tour, author, title, content] of announcements) {
      await client.query(
        "INSERT INTO announcements (tour_id, created_by, title, content) VALUES ($1, $2, $3, $4)",
        [tour.id, author, title, content]
      );
    }
    console.log(`✓ Created ${announcements.length} announcements`);

    // ─── Expenses ─────────────────────────────────────────────────────────────
    const expenses: [{ id: number }, number, number, string, string][] = [
      [golden, guide1.id, 1800, "TRANSPORT", "Bus rental deposit"],
      [golden, guide1.id, 2400, "ACCOMMODATION", "Hotel booking, 3 nights"],
      [gujarat2, guide2.id, 900, "TRANSPORT", "AC coach deposit"],
      [mumbaiTour, guide1.id, 4000, "ACCOMMODATION", "Hotel, 5 nights"],
      [mumbaiTour, guide1.id, 3500, "TRANSPORT", "Local transport"],
      [mumbaiTour, guide1.id, 2800, "FOOD", "Group meals"],
      [mumbaiTour, guide1.id, 2000, "MISC", "Entry fees"],
      [munnarTour, guide2.id, 9800, "MISC", "All-inclusive tea estate package"],
      [shimlaTour, guide3.id, 8100, "ACCOMMODATION", "Hill resort package"],
    ];
    for (const [tour, author, amount, category, description] of expenses) {
      await client.query(
        `INSERT INTO expenses (tour_id, created_by, amount, category, description)
         VALUES ($1, $2, $3, $4, $5)`,
        [tour.id, author, amount, category, description]
      );
    }
    await client.query(
      `UPDATE budgets b SET spent_amount =
         (SELECT COALESCE(SUM(amount), 0) FROM expenses e WHERE e.tour_id = b.tour_id)`
    );
    console.log(`✓ Created ${expenses.length} expenses`);

    // ─── Attendance ───────────────────────────────────────────────────────────
    const attendance: [{ id: number }, number, number, string[]][] = [
      // tour, day, verifying guide, one status per enrolled tourist
      [mumbaiTour, -2, guide1.id, ["present", "present", "present", "late", "absent"]],
      [mumbaiTour, -1, guide1.id, ["present", "present", "present", "present", "late"]],
      [munnarTour, -60, guide2.id, ["present", "present", "present", "absent"]],
      [shimlaTour, -40, guide3.id, ["present", "present"]],
    ];
    for (const [tour, day, guide, statuses] of attendance) {
      for (const [index, status] of statuses.entries()) {
        await client.query(
          `INSERT INTO attendance (user_id, tour_id, date, status, verified_by, verification_time, created_at)
           VALUES ($1, $2, CURRENT_DATE + $3::int, $4, $5,
             CURRENT_TIMESTAMP + make_interval(days => $3::int),
             CURRENT_TIMESTAMP + make_interval(days => $3::int))`,
          [everyone[index].id, tour.id, day, status, guide]
        );
      }
    }
    console.log("✓ Created attendance records");

    // ─── Incidents, safety & reports ──────────────────────────────────────────
    const incidents: [{ id: number }, number, number, string, string, string, string, string][] = [
      [
        munnarTour,
        guide2.id,
        -58,
        "Bus breakdown",
        "A replacement bus arrived within two hours.",
        "Munnar road",
        "HIGH",
        "RESOLVED",
      ],
      [
        mumbaiTour,
        guide1.id,
        -1,
        "Minor slip",
        "A participant slipped on wet steps. Bruise only.",
        "Gateway of India",
        "LOW",
        "OPEN",
      ],
    ];
    for (const [tour, reporter, day, title, description, location, severity, status] of incidents) {
      const { rows } = await client.query(
        `INSERT INTO incidents (tour_id, reported_by, title, description, location, severity, status,
           created_at, resolved_by, resolved_at, resolution_notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7::varchar, CURRENT_TIMESTAMP + make_interval(days => $8::int),
           CASE WHEN $7::varchar = 'RESOLVED' THEN $2::int END,
           CASE WHEN $7::varchar = 'RESOLVED' THEN CURRENT_TIMESTAMP + make_interval(days => $8::int) END,
           CASE WHEN $7::varchar = 'RESOLVED' THEN 'Handled on site' END)
         RETURNING id, status, created_at`,
        [tour.id, reporter, title, description, location, severity, status, day]
      );
      await client.query(
        `INSERT INTO incident_timeline (incident_id, user_id, action, note, created_at)
         SELECT $1::int, $2::int, 'REPORTED', NULL, $3::timestamp
         UNION ALL SELECT $1::int, $2::int, 'RESOLVED', 'Handled on site', $3::timestamp WHERE $4::text = 'RESOLVED'`,
        [rows[0].id, reporter, rows[0].created_at, status]
      );
    }
    const protocols: [{ id: number }, string, string, string][] = [
      [
        golden,
        "Emergency contact",
        "Add an emergency contact to your profile before departure.",
        "high",
      ],
      [
        mumbaiTour,
        "Stay with the group",
        "Tell your guide before leaving the group at any point.",
        "high",
      ],
      [mumbaiTour, "Medical kit", "The guide carries a first aid kit at all times.", "medium"],
      [
        himachalTour,
        "Altitude sickness",
        "Report headaches or dizziness above 3,000 m immediately.",
        "critical",
      ],
    ];
    for (const [tour, title, description, severity] of protocols) {
      await client.query(
        "INSERT INTO safety_protocols (tour_id, title, description, severity) VALUES ($1, $2, $3, $4)",
        [tour.id, title, description, severity]
      );
    }
    await client.query(
      `INSERT INTO daily_reports (tour_id, author_id, report_date, summary, issues)
       VALUES ($1, $2, CURRENT_DATE - 1, 'City walk completed. Everyone returned to the hotel by 8 PM.', 'One minor slip, treated on site.')`,
      [mumbaiTour.id, guide1.id]
    );
    console.log("✓ Created incidents, safety protocols and a daily report");

    await client.query("COMMIT");
    console.log("\n✅ Database seeded successfully!");
    console.log("\n📋 Test credentials (all use password: password123):");
    console.log("   Admin:   admin@toursync.com");
    console.log("   Guide:   guide1@toursync.com");
    console.log("   Tourist: tourist1@toursync.com");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("❌ Seeding failed, rolling back:", error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch(() => {
  process.exitCode = 1;
});
