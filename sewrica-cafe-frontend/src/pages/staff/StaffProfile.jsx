import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { authService, resolveMediaUrl } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/useLanguage';
import './StaffProfile.css';

const StaffProfile = () => {
  const { user, updateUser } = useAuth();
  const { t } = useLanguage();
  const [profile, setProfile] = useState({
    name: user?.name || '',
    phone: user?.phone || ''
  });
  const [selectedPicture, setSelectedPicture] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [password, setPassword] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setProfile({ name: user?.name || '', phone: user?.phone || '' });
  }, [user?.name, user?.phone]);

  useEffect(() => {
    if (!selectedPicture) {
      setPreviewUrl('');
      return undefined;
    }

    const objectUrl = URL.createObjectURL(selectedPicture);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedPicture]);

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    setSavingProfile(true);

    const formData = new FormData();
    formData.append('name', profile.name.trim());
    formData.append('phone', profile.phone.trim());
    if (selectedPicture) formData.append('profilePicture', selectedPicture);

    try {
      const result = await authService.updateProfile(formData);
      updateUser(result.user || result);
      setSelectedPicture(null);
      toast.success(t('Profile updated successfully'));
    } catch (error) {
      toast.error(error.message || t('Failed to update profile'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();
    if (password.newPassword !== password.confirmPassword) {
      toast.error(t('New passwords do not match'));
      return;
    }

    setSavingPassword(true);
    try {
      await authService.changePassword({
        currentPassword: password.currentPassword,
        newPassword: password.newPassword
      });
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success(t('Password changed successfully'));
    } catch (error) {
      toast.error(error.message || t('Failed to change password'));
    } finally {
      setSavingPassword(false);
    }
  };

  const avatar = previewUrl
    || user?.profileImageUrl
    || user?.profile_image_url
    || user?.profilePicture
    || user?.avatar;

  return (
    <section className="staff-profile">
      <header className="staff-profile-heading">
        <h2>{t('My Profile')}</h2>
        <p>{t('Manage your staff profile and account security')}</p>
      </header>

      <div className="staff-profile-grid">
        <form className="staff-profile-card" onSubmit={handleProfileSubmit}>
          <h3>{t('Personal details')}</h3>
          <div className="staff-profile-photo">
            {avatar
              ? <img src={resolveMediaUrl(avatar)} alt={t('Profile')} />
              : <span aria-hidden="true">{(user?.name || 'S').charAt(0).toUpperCase()}</span>}
          </div>
          <label className="staff-profile-photo-label" htmlFor="staff-profile-picture">
            {t('Upload profile picture')}
          </label>
          <input
            id="staff-profile-picture"
            className="staff-profile-file"
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            onChange={(event) => setSelectedPicture(event.target.files?.[0] || null)}
          />
          <label htmlFor="staff-profile-name">{t('Name')}</label>
          <input
            id="staff-profile-name"
            type="text"
            value={profile.name}
            onChange={(event) => setProfile({ ...profile, name: event.target.value })}
            autoComplete="name"
            required
            maxLength={100}
          />
          <label htmlFor="staff-profile-email">{t('Email Address')}</label>
          <input id="staff-profile-email" type="email" value={user?.email || ''} disabled />
          <label htmlFor="staff-profile-phone">{t('Phone')}</label>
          <input
            id="staff-profile-phone"
            type="tel"
            value={profile.phone}
            onChange={(event) => setProfile({ ...profile, phone: event.target.value })}
            autoComplete="tel"
            required
          />
          <button type="submit" disabled={savingProfile}>
            {savingProfile ? t('Saving...') : t('Save profile')}
          </button>
        </form>

        <form className="staff-profile-card" onSubmit={handlePasswordSubmit}>
          <h3>{t('Change password')}</h3>
          <p className="staff-profile-help">
            {t('Use the password provided by your administrator as your current password.')}
          </p>
          <label htmlFor="staff-current-password">{t('Current password')}</label>
          <input
            id="staff-current-password"
            type="password"
            value={password.currentPassword}
            onChange={(event) => setPassword({ ...password, currentPassword: event.target.value })}
            autoComplete="current-password"
            required
          />
          <label htmlFor="staff-new-password">{t('New password')}</label>
          <input
            id="staff-new-password"
            type="password"
            value={password.newPassword}
            onChange={(event) => setPassword({ ...password, newPassword: event.target.value })}
            autoComplete="new-password"
            minLength={8}
            required
          />
          <label htmlFor="staff-confirm-password">{t('Confirm new password')}</label>
          <input
            id="staff-confirm-password"
            type="password"
            value={password.confirmPassword}
            onChange={(event) => setPassword({ ...password, confirmPassword: event.target.value })}
            autoComplete="new-password"
            minLength={8}
            required
          />
          <button type="submit" disabled={savingPassword}>
            {savingPassword ? t('Saving...') : t('Change password')}
          </button>
        </form>
      </div>
    </section>
  );
};

export default StaffProfile;
