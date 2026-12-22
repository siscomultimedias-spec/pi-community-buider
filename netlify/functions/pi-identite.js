exports.handler = async function (event) {

    const headers = {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "POST, OPTIONS"
    };

    // Autoriser la requête OPTIONS
    if (event.httpMethod === "OPTIONS") {
        return {
            statusCode: 204,
            headers,
            body: ""
        };
    }

    // Accepter uniquement POST
    if (event.httpMethod !== "POST") {
        return {
            statusCode: 405,
            headers,
            body: JSON.stringify({
                error: "Méthode non autorisée"
            })
        };
    }

    try {

        const body = JSON.parse(event.body || "{}");
        const accessToken = body.accessToken;

        if (!accessToken) {
            return {
                statusCode: 400,
                headers,
                body: JSON.stringify({
                    error: "Jeton Pi manquant"
                })
            };
        }

        // Vérification officielle auprès de Pi Network
        const piResponse = await fetch(
            "https://api.minepi.com/v2/me",
            {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${accessToken}`
                }
            }
        );

        if (!piResponse.ok) {
            return {
                statusCode: 401,
                headers,
                body: JSON.stringify({
                    error: "Identité Pi non vérifiée"
                })
            };
        }

        const pioneer = await piResponse.json();

        if (!pioneer.uid) {
            return {
                statusCode: 401,
                headers,
                body: JSON.stringify({
                    error: "UID Pi introuvable"
                })
            };
        }

        // Retourner uniquement les informations vérifiées
        return {
            statusCode: 200,
            headers,
            body: JSON.stringify({
                success: true,
                uid: pioneer.uid,
                username: pioneer.username
            })
        };

    } catch (error) {

        console.error("Erreur vérification Pi :", error.message);

        return {
            statusCode: 500,
            headers,
            body: JSON.stringify({
                error: "Erreur interne de vérification"
            })
        };
    }
};
