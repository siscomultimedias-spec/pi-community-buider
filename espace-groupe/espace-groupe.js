// ========================================
// ESPACE DU GROUPE
// ========================================

// Récupérer l'identifiant du groupe
const urlParams = new URLSearchParams(window.location.search);
const groupId = urlParams.get("id");

console.log("ID du groupe :", groupId);


// ========================================
// NAVIGATION ENTRE LES RUBRIQUES
// ========================================

const menuButtons = document.querySelectorAll(".group-menu-button");

menuButtons.forEach(button => {

    button.addEventListener("click", function () {

        // Retirer la classe active des boutons
        menuButtons.forEach(btn => {
            btn.classList.remove("active");
        });

        // Activer le bouton sélectionné
        this.classList.add("active");

        // Masquer toutes les rubriques
        document.querySelectorAll(".group-section").forEach(section => {
            section.classList.remove("active");
        });

        // Afficher la rubrique sélectionnée
        const sectionName = this.dataset.section;

        document.getElementById(sectionName + "Section")
            .classList.add("active");

    });

});


// ========================================
// BOUTON RETOUR
// ========================================

document.getElementById("backButton").addEventListener("click", function () {
    window.history.back();
});


// ========================================
// CHARGER LES INFORMATIONS DU GROUPE
// ========================================

async function loadGroup() {

    if (!groupId) {
        console.error("Aucun ID de groupe dans l'URL.");
        document.getElementById("groupName").textContent =
            "Groupe introuvable";
        return;
    }

    try {

        const { data: group, error } = await supabaseClient
            .from("groups")
            .select("*")
            .eq("id", groupId)
            .single();

        if (error) throw error;

        if (!group) {
            throw new Error("Groupe introuvable.");
        }

        // Afficher les informations
        document.getElementById("groupType").textContent =
            group.type || "Groupe";

        document.getElementById("groupName").textContent =
            group.name || "Nom du groupe";

        document.getElementById("groupLocation").textContent =
            "🌍 " + (
                group.city ||
                group.country ||
                group.location ||
                "Localisation non renseignée"
            );

        // Informations détaillées
        const groupInfo = document.getElementById("groupInfo");

        groupInfo.innerHTML = "";

        const details = [
            ["Nom", group.name],
            ["Type", group.type],
            ["Pays", group.country],
            ["Ville", group.city],
            ["Créateur", group.creator]
        ];

        details.forEach(([label, value]) => {

            const paragraph = document.createElement("p");
            const strong = document.createElement("strong");

            strong.textContent = label + " : ";

            paragraph.appendChild(strong);
            paragraph.appendChild(
                document.createTextNode(value || "Non renseigné")
            );

            groupInfo.appendChild(paragraph);

        });

        // Charger les membres
        await loadMembers();

    } catch (error) {

        console.error("Erreur de chargement du groupe :", error);

        document.getElementById("groupName").textContent =
            "Erreur de chargement";

    }

}


// ========================================
// CHARGER LES MEMBRES
// ========================================

async function loadMembers() {

    const membersList = document.getElementById("membersList");

    membersList.textContent = "Chargement des membres...";

    try {

        const { data: members, error } = await supabaseClient
            .from("group_members")
            .select("username, role, user_id")
            .eq("group_id", groupId)
            .order("joined_at", { ascending: true });

        if (error) throw error;

        membersList.innerHTML = "";

        const totalMembers = members.length;

        document.getElementById("memberCount").textContent =
            totalMembers;

        if (totalMembers === 0) {

            membersList.textContent = "Aucun membre pour le moment.";
            return;

        }

        members.forEach(member => {

            const card = document.createElement("div");

            card.style.padding = "14px";
            card.style.marginBottom = "10px";
            card.style.borderBottom = "1px solid #eee";

            const username = document.createElement("strong");

            username.textContent = "👤 " + member.username;

            const role = document.createElement("p");

            role.textContent =
                member.role === "creator"
                    ? "👑 Créateur du groupe"
                    : "Membre";

            card.appendChild(username);
            card.appendChild(role);

            membersList.appendChild(card);

        });

    } catch (error) {

        console.error("Erreur de chargement des membres :", error);

        membersList.textContent =
            "Impossible de charger les membres.";

    }

}
// ========================================
// AUTHENTIFICATION PI ET DISCUSSIONS
// ========================================

let piAccessToken = null;
let piUsername = null;
let messagesTimer = null;

// Initialiser Pi en Mainnet
async function initializePiMessaging() {

    const status = document.getElementById("messageStatus");
    const sendButton = document.getElementById("sendMessageButton");

    try {

        if (typeof Pi === "undefined") {
            throw new Error("SDK Pi introuvable.");
        }

        Pi.init({
            version: "2.0",
            sandbox: false
        });

        status.textContent = "Connexion à Pi...";

        const auth = await Pi.authenticate(
            ["username"],
            function (payment) {
                console.log("Paiement incomplet :", payment);
            }
        );

        piAccessToken = auth.accessToken;
        piUsername = auth.user.username;

        if (!piAccessToken || !piUsername) {
            throw new Error("Authentification Pi incomplète.");
        }

        status.textContent = "Connecté en tant que @" + piUsername;

        sendButton.disabled = false;

        await loadMessages();

        // Actualiser les discussions toutes les 15 secondes
        messagesTimer = setInterval(loadMessages, 15000);

    } catch (error) {

        console.error("Erreur Pi :", error);

        status.textContent =
            "Connexion Pi impossible. Ouvrez cette page dans Pi Browser.";

        sendButton.disabled = true;

    }
}


// ========================================
// CHARGER LES MESSAGES
// ========================================

async function loadMessages() {

    if (!piAccessToken || !groupId) return;

    const messagesList = document.getElementById("messagesList");
    const messageCount = document.getElementById("messageCount");

    try {

        const response = await fetch(
            "/.netlify/functions/messages?groupId=" +
            encodeURIComponent(groupId),
            {
                method: "GET",
                headers: {
                    "Authorization": "Bearer " + piAccessToken
                }
            }
        );

        const result = await response.json();

if (!response.ok) {
    console.error("Erreur détaillée du serveur :", result);

    throw new Error(
        (result.error || "Erreur de chargement.") +
        " | HTTP : " + response.status +
        " | Détail : " + (result.details || "Non fourni")
    );
}

        const messages = result.messages || [];

        messagesList.innerHTML = "";

        messageCount.textContent = messages.length;

        if (messages.length === 0) {

            messagesList.textContent =
                "Aucun message pour le moment. Lancez la discussion !";

            return;
        }

        messages.forEach(message => {

            const card = document.createElement("div");
            card.className = "message-card";

            const author = document.createElement("strong");

            author.textContent = "@" + message.username;

            const content = document.createElement("p");

            content.textContent = message.message;

            const date = document.createElement("small");

            date.textContent = new Date(
                message.created_at
            ).toLocaleString("fr-FR");

            card.appendChild(author);
            card.appendChild(content);
            card.appendChild(date);

            messagesList.appendChild(card);

        });

    } catch (error) {

        console.error("Erreur messages :", error);

        messagesList.textContent =
            "Impossible de charger les discussions.";

    }
}


// ========================================
// ENVOYER UN MESSAGE
// ========================================

document.getElementById("sendMessageButton")
    .addEventListener("click", async function () {

        const input = document.getElementById("messageInput");
        const status = document.getElementById("messageStatus");

        const message = input.value.trim();

        if (!piAccessToken) {
            status.textContent = "Connectez-vous avec Pi.";
            return;
        }

        if (!message) {
            status.textContent = "Écrivez un message.";
            return;
        }

        if (message.length > 1000) {
            status.textContent = "Maximum 1000 caractères.";
            return;
        }

        this.disabled = true;

        status.textContent = "Envoi en cours...";

        try {

            const response = await fetch(
                "/.netlify/functions/messages",
                {
                    method: "POST",

                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": "Bearer " + piAccessToken
                    },

                    body: JSON.stringify({
                        groupId: groupId,
                        message: message
                    })
                }
            );

            const result = await response.json();

if (!response.ok) {
    console.error("Erreur détaillée du serveur :", result);

    throw new Error(
        (result.error || "Échec de l'envoi.") +
        " | HTTP : " + response.status +
        " | Détail : " + (result.details || "Non fourni")
    );
}

            input.value = "";

            status.textContent = "Message envoyé !";

            await loadMessages();

        } catch (error) {

            console.error("Erreur envoi :", error);

            status.textContent =
                error.message || "Impossible d'envoyer le message.";

        } finally {

            this.disabled = false;

        }

    });

// ========================================
// DÉMARRAGE
// ========================================

loadGroup();
initializePiMessaging();
