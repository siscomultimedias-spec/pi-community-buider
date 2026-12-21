const PiNetwork = require("pi-backend");
const { createClient } = require("@supabase/supabase-js");
const crypto = require("crypto");

const PI_API_KEY = process.env.PI_API_KEY;
const PI_WALLET_PRIVATE_SEED =
  process.env.PI_WALLET_PRIVATE_SEED;

const A2U_TEST_SECRET = process.env.A2U_TEST_SECRET;

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

exports.handler = async (event) => {

  // 1. Autoriser uniquement POST
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      body: JSON.stringify({
        error: "Méthode non autorisée."
      })
    };
  }

  try {

    // 2. Vérifier les configurations
    if (
      !PI_API_KEY ||
      !PI_WALLET_PRIVATE_SEED ||
      !A2U_TEST_SECRET ||
      !process.env.SUPABASE_URL ||
      !process.env.SUPABASE_SERVICE_ROLE_KEY
    ) {
      throw new Error("Configuration serveur incomplète.");
    }

    // 3. Vérifier le secret d'accès
    const receivedSecret =
      event.headers["x-test-secret"] ||
      event.headers["X-Test-Secret"];

    if (
      typeof receivedSecret !== "string" ||
      receivedSecret.length !== A2U_TEST_SECRET.length ||
      !crypto.timingSafeEqual(
        Buffer.from(receivedSecret),
        Buffer.from(A2U_TEST_SECRET)
      )
    ) {
      return {
        statusCode: 401,
        body: JSON.stringify({
          error: "Accès non autorisé."
        })
      };
    }

    // 4. Lire les données reçues
    const {
      recipients,
      confirmation
    } = JSON.parse(event.body || "{}");

    if (confirmation !== "EXECUTER_5_TESTS") {
      return {
        statusCode: 400,
        body: JSON.stringify({
          error: "Confirmation requise."
        })
      };
    }

    // 5. Vérifier exactement cinq destinataires
    if (!Array.isArray(recipients) || recipients.length !== 5) {
      return {
        statusCode: 400,
        body: JSON.stringify({
          error: "Il faut exactement cinq destinataires."
        })
      };
    }

    // 6. Vérifier les UID et les montants
    for (const user of recipients) {

      if (
        typeof user.uid !== "string" ||
        !user.uid.trim() ||
        !Number.isFinite(user.amount) ||
        user.amount <= 0
      ) {
        throw new Error("UID ou montant invalide.");
      }

      user.uid = user.uid.trim();
    }

    // 7. Empêcher les UID en double
    const uids = recipients.map(user => user.uid);

    if (new Set(uids).size !== 5) {
      throw new Error(
        "Les cinq destinataires doivent être différents."
      );
    }

    // 8. Vérifier que les UID n'ont jamais été enregistrés
    const { data: existing, error: searchError } =
      await supabase
        .from("a2u_test_payments")
        .select("uid, status")
        .in("uid", uids);

    if (searchError) {
      throw new Error(
        "Erreur de vérification Supabase : " +
        searchError.message
      );
    }

    if (existing && existing.length > 0) {
      throw new Error(
        "Au moins un destinataire possède déjà un paiement enregistré. Aucun paiement lancé."
      );
    }

    // 9. Créer un identifiant unique pour cette série
    const batchId = crypto.randomUUID();

    // 10. Enregistrer les cinq paiements avant leur exécution
    const records = recipients.map(user => ({
      batch_id: batchId,
      uid: user.uid,
      amount: user.amount,
      status: "pending"
    }));

    const { error: insertError } = await supabase
      .from("a2u_test_payments")
      .insert(records);

    if (insertError) {
      throw new Error(
        "Impossible d'enregistrer les paiements : " +
        insertError.message
      );
    }

    // 11. Initialiser Pi Backend
    const pi = new PiNetwork(
      PI_API_KEY,
      PI_WALLET_PRIVATE_SEED
    );

    const results = [];

    // 12. Traiter les cinq paiements individuellement
    for (const user of recipients) {

      let paymentId = null;
let txid = null;

      try {

        // Créer le paiement
        paymentId = await pi.createPayment({
          amount: user.amount,
          memo: "Test Pi Community Builder",
          metadata: {
            purpose: "test_transaction",
            project: "PI COMMUNITY BUILDER",
            batchId: batchId
          },
          uid: user.uid
        });

        // Enregistrer immédiatement le paymentId
        const { error: paymentSaveError } = await supabase
          .from("a2u_test_payments")
          .update({
            payment_id: paymentId,
            status: "created",
            updated_at: new Date().toISOString()
          })
          .eq("batch_id", batchId)
          .eq("uid", user.uid);

        if (paymentSaveError) {
          throw new Error(
            "Impossible d'enregistrer le paymentId : " +
            paymentSaveError.message
          );
        }

        // Soumettre la transaction
        txid = await pi.submitPayment(paymentId);

        // Enregistrer le txid
        const { error: txSaveError } = await supabase
          .from("a2u_test_payments")
          .update({
            txid: txid,
            status: "submitted",
            updated_at: new Date().toISOString()
          })
          .eq("batch_id", batchId)
          .eq("uid", user.uid);

        if (txSaveError) {
          throw new Error(
            "Impossible d'enregistrer le txid : " +
            txSaveError.message
          );
        }

        // Finaliser le paiement
        const completed = await pi.completePayment(
          paymentId,
          txid
        );

        // Vérifier la finalisation
        if (
          !completed ||
          !completed.status ||
          !completed.status.developer_completed ||
          !completed.status.transaction_verified
        ) {
          throw new Error(
            "La finalisation du paiement n'est pas confirmée."
          );
        }

        // Enregistrer le succès
        const { error: completeSaveError } = await supabase
          .from("a2u_test_payments")
          .update({
            status: "completed",
            updated_at: new Date().toISOString()
          })
          .eq("batch_id", batchId)
          .eq("uid", user.uid);

        if (completeSaveError) {
          throw new Error(
            "Paiement effectué, mais erreur d'enregistrement : " +
            completeSaveError.message
          );
        }

        results.push({
          uid: user.uid,
          paymentId: paymentId,
          txid: txid,
          status: "completed"
        });

      } catch (error) {

        // Ne pas déclarer échouée une transaction
        // qui a déjà été soumise à la blockchain.
        let recoveryStatus = "failed";

        if (paymentId && !txid) {
          recoveryStatus = "created";
        }

        if (txid) {
          recoveryStatus = "submitted";
        }

        await supabase
          .from("a2u_test_payments")
          .update({
            status: recoveryStatus,
            updated_at: new Date().toISOString()
          })
          .eq("batch_id", batchId)
          .eq("uid", user.uid);

        results.push({
          uid: user.uid,
          paymentId: paymentId,
          txid: txid,
          status: recoveryStatus,
          error: error.message
        });

        // Arrêter la série pour éviter les paiements suivants
        break;
      }
    }

    // 13. Retourner le résultat
    const successCount = results.filter(
      item => item.status === "completed"
    ).length;

    return {
      statusCode: successCount === 5 ? 200 : 207,
      body: JSON.stringify({
        success: successCount === 5,
        batchId: batchId,
        total: 5,
        completed: successCount,
        transactions: results
      })
    };

  } catch (error) {

    console.error("Erreur paiement Pi :", error);

    return {
      statusCode: 500,
      body: JSON.stringify({
        success: false,
        error: error.message
      })
    };
  }
};
