exports.handler = async (event) => {

  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
  };

  const response = (statusCode, data) => ({
    statusCode,
    headers,
    body: JSON.stringify(data)
  });

  if (event.httpMethod === "OPTIONS") {
    return response(200, { success: true });
  }

  if (!["GET", "POST"].includes(event.httpMethod)) {
    return response(405, { error: "Méthode non autorisée" });
  }

  try {

    // 1. Récupérer les variables sécurisées
    const SUPABASE_URL = process.env.SUPABASE_URL;
    const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!SUPABASE_URL || !SUPABASE_KEY) {
      return response(500, {
        error: "Configuration serveur incomplète"
      });
    }

    // 2. Vérifier le token Pi
    const authHeader = event.headers.authorization ||
                       event.headers.Authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return response(401, {
        error: "Authentification Pi requise"
      });
    }

    const accessToken = authHeader.substring(7);

    const piResponse = await fetch(
      "https://api.minepi.com/v2/me",
      {
        headers: {
          "Authorization": `Bearer ${accessToken}`
        }
      }
    );

    if (!piResponse.ok) {
      return response(401, {
        error: "Identité Pi non vérifiée"
      });
    }

    const pioneer = await piResponse.json();
    const username = pioneer.username;

    if (!username) {
      return response(401, {
        error: "Utilisateur Pi invalide"
      });
    }

    // 3. Retrouver le Pioneer dans Supabase
    const userUrl =
      `${SUPABASE_URL}/rest/v1/users` +
      `?username=eq.${encodeURIComponent(username)}` +
      `&select=id,username&limit=1`;

    const userResponse = await fetch(userUrl, {
      headers: {
        "apikey": SUPABASE_KEY
      }
    });

    if (!userResponse.ok) {
  const errorDetails = await userResponse.text();

  console.error("Erreur Supabase utilisateurs :", {
    status: userResponse.status,
    details: errorDetails
  });

  return response(500, {
    error: "Erreur de vérification utilisateur",
    status: userResponse.status,
    details: errorDetails
  });
}

    const users = await userResponse.json();

    if (!users.length) {
      return response(403, {
        error: "Profil utilisateur introuvable"
      });
    }

    const user = users[0];

    // 4. Récupérer les paramètres du groupe
    let groupId;
    let message;

    if (event.httpMethod === "GET") {

      groupId = event.queryStringParameters?.groupId;

    } else {

      const body = JSON.parse(event.body || "{}");

      groupId = body.groupId;
      message = body.message;

    }

    groupId = Number(groupId);

    if (!Number.isInteger(groupId) || groupId <= 0) {
      return response(400, {
        error: "Identifiant de groupe invalide"
      });
    }

    // 5. Vérifier l'appartenance au groupe
    const membershipUrl =
      `${SUPABASE_URL}/rest/v1/group_members` +
      `?group_id=eq.${groupId}` +
      `&user_id=eq.${user.id}` +
      `&select=id&limit=1`;

    const membershipResponse = await fetch(membershipUrl, {
      headers: {
        "apikey": SUPABASE_KEY
      }
    });

    if (!membershipResponse.ok) {
      return response(500, {
        error: "Erreur de vérification du groupe"
      });
    }

    const memberships = await membershipResponse.json();

    if (!memberships.length) {
      return response(403, {
        error: "Tu ne fais pas partie de ce groupe"
      });
    }

    // 6. Charger les messages
    if (event.httpMethod === "GET") {

      const messagesUrl =
        `${SUPABASE_URL}/rest/v1/messages` +
        `?group_id=eq.${groupId}` +
        `&select=id,group_id,username,message,created_at` +
        `&order=created_at.asc`;

      const messagesResponse = await fetch(messagesUrl, {
        headers: {
          "apikey": SUPABASE_KEY
        }
      });

      if (!messagesResponse.ok) {
        return response(500, {
          error: "Impossible de charger les messages"
        });
      }

      const messages = await messagesResponse.json();

      return response(200, {
        success: true,
        messages
      });
    }

    // 7. Enregistrer un nouveau message
    if (typeof message !== "string" ||
        !message.trim() ||
        message.length > 1000) {

      return response(400, {
        error: "Message invalide (maximum 1000 caractères)"
      });

    }

    const insertResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/messages`,
      {
        method: "POST",
        headers: {
          "apikey": SUPABASE_KEY,
          "Content-Type": "application/json",
          "Prefer": "return=representation"
        },
        body: JSON.stringify({
          group_id: groupId,
          username: username,
          message: message.trim()
        })
      }
    );

    if (!insertResponse.ok) {
      return response(500, {
        error: "Impossible d'enregistrer le message"
      });
    }

    const inserted = await insertResponse.json();

    return response(201, {
      success: true,
      message: inserted[0]
    });

  } catch (error) {

    return response(500, {
      error: "Erreur interne du serveur"
    });

  }

};
