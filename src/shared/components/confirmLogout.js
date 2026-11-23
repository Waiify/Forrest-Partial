import Swal from "sweetalert2";

export default async function confirmLogout() {
  const result = await Swal.fire({
    title: "Log out?",
    text: "Are you sure you want to log out?",
    icon: "question",
    width: 340,
    padding: "0.75rem",
    customClass: {
      popup: "!rounded-xl !text-sm",
      title: "!text-base",
      htmlContainer: "!text-sm",
    },
    showCancelButton: true,
    confirmButtonText: "Log out",
    cancelButtonText: "Cancel",
    confirmButtonColor: "#2F9E7A",
  });

  return result.isConfirmed;
}
