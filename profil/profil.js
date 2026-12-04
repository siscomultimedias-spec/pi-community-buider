// ========================================
// PROFIL UTILISATEUR
// PI COMMUNITY BUILDER
// ========================================

const profileUsername = document.getElementById("profileUsername");
const profileStatus = document.getElementById("profileStatus");
const profileCountry = document.getElementById("profileCountry");
const profileCity = document.getElementById("profileCity");

const groupsCount = document.getElementById("groupsCount");
const ideasCount = document.getElementById("ideasCount");
const invitationsCount = document.getElementById("invitationsCount");
// FORMULAIRE DE MODIFICATION DU PROFIL

const editProfileButton =
    document.getElementById("editProfileButton");

const profileEditForm =
    document.getElementById("profileEditForm");

const editCountry =
    document.getElementById("editCountry");

const editCity =
    document.getElementById("editCity");

const saveProfileButton =
    document.getElementById("saveProfileButton");

const cancelProfileButton =
    document.getElementById("cancelProfileButton");

// =========================
// CHARGEMENT DU PROFIL
// =========================

async function loadProfile() {

    try {

        // Récupérer le Pioneer connecté
        const piUsername = localStorage.getItem("pi_username");

        if (!piUsername) {

            profileUsername.textContent = "Non connecté";
            profileStatus.textContent = "Non déterminé";
            profileCountry.textContent = "Non renseigné";
            profileCity.textContent = "Non renseignée";

            return;
        }


        // Rechercher l'utilisateur dans Supabase
        const { data: user, error } = await supabaseClient
            .from("users")
            .select("username, user_type, country, city")
            .eq("username", piUsername)
            .maybeSingle();


        if (error) {

            console.error(
                "Erreur chargement profil :",
                error
            );

            profileUsername.textContent = piUsername;
            profileStatus.textContent = "Pioneer";

            return;
        }


        if (!user) {

            profileUsername.textContent = piUsername;
            profileStatus.textContent = "Pioneer";

            return;
        }


        // =========================
        // AFFICHAGE DES INFORMATIONS
        // =========================

        profileUsername.textContent =
            user.username || piUsername;


        if (user.user_type === "pioneer") {
            profileStatus.textContent = "Pioneer";
        } else {
            profileStatus.textContent =
                user.user_type || "Non déterminé";
        }


        profileCountry.textContent =
            user.country || "Non renseigné";


        profileCity.textContent =
            user.city || "Non renseignée";
// Préremplir le formulaire
editCountry.value = user.country || "";
editCity.value = user.city || "";

        // Pour le moment ces statistiques
        // restent à 0.
        groupsCount.textContent = "0";
        ideasCount.textContent = "0";
        invitationsCount.textContent = "0";


    } catch (error) {

        console.error(
            "Erreur lors du chargement du profil :",
            error
        );

    }

}

// =========================
// MODIFICATION DU PROFIL
// =========================

// Ouvrir le formulaire
editProfileButton.addEventListener("click", function () {
    profileEditForm.hidden = false;
});

// Annuler la modification
cancelProfileButton.addEventListener("click", function () {
    editCountry.value =
        profileCountry.textContent === "Non renseigné"
            ? ""
            : profileCountry.textContent;

    editCity.value =
        profileCity.textContent === "Non renseignée"
            ? ""
            : profileCity.textContent;

    profileEditForm.hidden = true;
});

// Enregistrer dans Supabase
saveProfileButton.addEventListener("click", async function () {

    const piUsername = localStorage.getItem("pi_username");

    const country = editCountry.value.trim();
    const city = editCity.value.trim();

    if (!piUsername) {
        alert("Connectez-vous avec Pi Network.");
        return;
    }

    if (!country || !city) {
        alert("Veuillez renseigner le pays et la ville.");
        return;
    }

    saveProfileButton.disabled = true;

    try {

        const { data, error } = await supabaseClient
            .from("users")
            .update({
                country: country,
                city: city
            })
            .eq("username", piUsername)
            .select("id")
            .maybeSingle();

        if (error) {
            throw error;
        }

        if (!data) {
            throw new Error("Profil introuvable dans Supabase.");
        }

        profileCountry.textContent = country;
        profileCity.textContent = city;

        profileEditForm.hidden = true;

        alert("Votre profil a été mis à jour avec succès !");

    } catch (error) {

        console.error("Erreur modification profil :", error);

        alert("Échec de l'enregistrement : " + error.message);

    } finally {

        saveProfileButton.disabled = false;

    }

});
// =========================
// DÉMARRAGE
// =========================

loadProfile();