
import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  Platform,
  ScrollView,
  Pressable,
  TextInput,
  Alert,
    Modal,
} from 'react-native';

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  sendPasswordResetEmail,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
} from 'firebase/auth';

import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';

import { auth, db } from './firebase';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';

const DEFAULT_TASKS = [
  'HANUMAN CHALISA',
  'RUN',
  'STOTRA',
];

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let webReminderTimeout = null;

function showMessage(title, message) {
  if (Platform.OS === 'web') {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

async function requestNotificationPermission() {
  if (Platform.OS === 'web') {
    if (!('Notification' in window)) {
      showMessage(
        'Not supported',
        'Your browser does not support notifications.'
      );
      return false;
    }

    const permission = await Notification.requestPermission();
    return permission === 'granted';
  }

  const { status } =
    await Notifications.requestPermissionsAsync();

  return status === 'granted';
}

async function scheduleDailyReminder(hour, minute) {
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    showMessage('Invalid time', 'Please enter a valid reminder time.');
    return;
  }

  const permission = await requestNotificationPermission();

  if (!permission) {
    showMessage(
      'Permission required',
      'Please allow notifications to use reminders.'
    );
    return;
  }

  if (Platform.OS === 'web') {
    if (webReminderTimeout !== null) {
      window.clearTimeout(webReminderTimeout);
    }

    const scheduleNext = () => {
      const now = new Date();
      const next = new Date();

      next.setHours(hour, minute, 0, 0);

      if (next <= now) {
        next.setDate(next.getDate() + 1);
      }

      const delay = next.getTime() - now.getTime();

      webReminderTimeout = window.setTimeout(() => {
        new Notification('Achievement Calendar 🌟', {
          body: 'Time to complete your daily activities!',
        });

        scheduleNext();
      }, delay);
    };

    scheduleNext();
    return;
  }

  await Notifications.cancelAllScheduledNotificationsAsync();

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Achievement Calendar 🌟',
      body: 'Time to complete your daily activities!',
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });
}

async function cancelDailyReminder() {
  if (Platform.OS === 'web') {
    if (webReminderTimeout !== null) {
      window.clearTimeout(webReminderTimeout);
      webReminderTimeout = null;
    }
    return;
  }

  await Notifications.cancelAllScheduledNotificationsAsync();
}

function makeDateKey(year, month, day) {
  return `${year}-${month}-${day}`;
}

export default function App() {
  // AUTHENTICATION
  const [user, setUser] = React.useState(null);
  const [isLogin, setIsLogin] = React.useState(true);
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [passwordStrength, setPasswordStrength] = React.useState('');
  const [authError, setAuthError] = React.useState('');
  const [authMessage, setAuthMessage] = React.useState('');
  const [authLoading, setAuthLoading] = React.useState(false);

  // PROFILE
  const [displayName, setDisplayName] = React.useState('');
  const [showProfile, setShowProfile] = React.useState(false);
  const [isEditingProfile, setIsEditingProfile] = React.useState(false);
    // ACCOUNT DELETION
  const [showDeleteModal, setShowDeleteModal] = React.useState(false);
  const [deletePassword, setDeletePassword] = React.useState('');
  const [deleteError, setDeleteError] = React.useState('');
  const [isDeletingAccount, setIsDeletingAccount] = React.useState(false);

  // CALENDAR
  const today = new Date();

  const [currentMonth, setCurrentMonth] =
    React.useState(today.getMonth());

  const [currentYear, setCurrentYear] =
    React.useState(today.getFullYear());

  const [selectedDate, setSelectedDate] = React.useState(
    today.getDate()
  );

  // ACHIEVEMENTS
  const [completedTasksByDate, setCompletedTasksByDate] =
    React.useState({});

  const [customTasks, setCustomTasks] = React.useState([]);
  const [newActivity, setNewActivity] = React.useState('');
  const [editingTask, setEditingTask] = React.useState(null);
  const [editedActivity, setEditedActivity] = React.useState('');

  // NOTES
  const [notes, setNotes] = React.useState({});

  // REMINDERS
  const [reminderHour, setReminderHour] = React.useState('20');
  const [reminderMinute, setReminderMinute] = React.useState('00');

  // DATA LOADING
  const [isDataLoaded, setIsDataLoaded] = React.useState(false);
  const [loadedUserId, setLoadedUserId] = React.useState(null);

  // STREAK
  const [dailyStreak, setDailyStreak] = React.useState(0);

  const allTasks = [...DEFAULT_TASKS, ...customTasks];

  const daysInMonth = new Date(
    currentYear,
    currentMonth + 1,
    0
  ).getDate();

  const firstDay = new Date(
    currentYear,
    currentMonth,
    1
  ).getDay();

  const monthName = new Date(
    currentYear,
    currentMonth,
    1
  ).toLocaleString('default', {
    month: 'long',
  });

  // CHECK AUTHENTICATION
  React.useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (currentUser) => {
        setUser(currentUser);
      }
    );

    return unsubscribe;
  }, []);

  // LOAD USER PROFILE
  React.useEffect(() => {
    const loadProfile = async () => {
      if (!user) {
        setDisplayName('');
        return;
      }

      try {
        const profileDoc = doc(
          db,
          'users',
          user.uid,
          'profile',
          'data'
        );

        const snapshot = await getDoc(profileDoc);

        if (snapshot.exists()) {
          setDisplayName(
            snapshot.data().displayName || ''
          );
        } else {
          setDisplayName('');
        }
      } catch (error) {
        console.log('Profile loading error:', error);
      }
    };

    loadProfile();
  }, [user]);

  // LOAD CALENDAR DATA
  React.useEffect(() => {
    let active = true;

    const loadData = async () => {
      if (!user) {
        setCompletedTasksByDate({});
        setCustomTasks([]);
        setNotes({});
        setLoadedUserId(null);
        setIsDataLoaded(false);
        return;
      }

      setIsDataLoaded(false);
      setLoadedUserId(null);

      try {
        const userDoc = doc(
          db,
          'users',
          user.uid,
          'calendar',
          'data'
        );

        const snapshot = await getDoc(userDoc);

        if (!active) return;

        if (snapshot.exists()) {
          const data = snapshot.data();

          setCompletedTasksByDate(
            data.completedTasksByDate || {}
          );

          setCustomTasks(data.customTasks || []);
          setNotes(data.notes || {});

          setReminderHour(
            String(data.reminderHour ?? '20')
          );

          setReminderMinute(
            String(data.reminderMinute ?? '00')
          );
        } else {
          setCompletedTasksByDate({});
          setCustomTasks([]);
          setNotes({});
          setReminderHour('20');
          setReminderMinute('00');
        }

        setLoadedUserId(user.uid);
        setIsDataLoaded(true);
      } catch (error) {
        console.log('Firebase loading error:', error);

        if (active) {
          showMessage(
            'Error',
            'Could not load your achievements.'
          );
        }
      }
    };

    loadData();

    return () => {
      active = false;
    };
  }, [user]);

  // SAVE CALENDAR DATA
  React.useEffect(() => {
    if (
      !user ||
      !isDataLoaded ||
      loadedUserId !== user.uid
    ) {
      return;
    }

    const saveData = async () => {
      try {
        const userDoc = doc(
          db,
          'users',
          user.uid,
          'calendar',
          'data'
        );

        await setDoc(userDoc, {
          completedTasksByDate,
          customTasks,
          notes,
          reminderHour,
          reminderMinute,
        });
      } catch (error) {
        console.log('Firebase saving error:', error);
      }
    };

    saveData();
  }, [
    user,
    isDataLoaded,
    loadedUserId,
    completedTasksByDate,
    customTasks,
    notes,
    reminderHour,
    reminderMinute,
  ]);

  // SELECTED DATE DATA
  const selectedDateKey = selectedDate
    ? makeDateKey(
        currentYear,
        currentMonth,
        selectedDate
      )
    : null;

  const completedTasks = selectedDateKey
    ? completedTasksByDate[selectedDateKey] || []
    : [];

  const dailyProgress =
    allTasks.length === 0
      ? 0
      : Math.round(
          (completedTasks.length / allTasks.length) * 100
        );

  // TOGGLE ACTIVITY
  const toggleTask = (task) => {
    if (!selectedDateKey) {
      showMessage(
        'Select a date',
        'Please select a calendar date first.'
      );
      return;
    }

    setCompletedTasksByDate((previous) => {
      const current = previous[selectedDateKey] || [];

      const updated = current.includes(task)
        ? current.filter((item) => item !== task)
        : [...current, task];

      return {
        ...previous,
        [selectedDateKey]: updated,
      };
    });
  };

  // ADD ACTIVITY
  const addActivity = () => {
    const activity = newActivity.trim();

    if (!activity) {
      showMessage(
        'Activity required',
        'Please enter an activity name.'
      );
      return;
    }

    const exists = allTasks.some(
      (task) => task.toLowerCase() === activity.toLowerCase()
    );

    if (exists) {
      showMessage(
        'Already exists',
        'This activity is already in your list.'
      );
      return;
    }

    setCustomTasks((previous) => [
      ...previous,
      activity,
    ]);

    setNewActivity('');
  };

  // DELETE ACTIVITY
  const deleteActivity = (task) => {
    const confirmed = Platform.OS === 'web'
      ? window.confirm(`Delete "${task}"?`)
      : true;

    if (!confirmed) return;

    if (Platform.OS !== 'web') {
      Alert.alert(
        'Delete activity',
        `Are you sure you want to delete "${task}"?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => removeActivity(task),
          },
        ]
      );
      return;
    }

    removeActivity(task);
  };

  const removeActivity = (task) => {
    setCustomTasks((previous) =>
      previous.filter((item) => item !== task)
    );

    setCompletedTasksByDate((previous) => {
      const updated = {};

      Object.keys(previous).forEach((date) => {
        updated[date] = (previous[date] || []).filter(
          (item) => item !== task
        );
      });

      return updated;
    });

    if (editingTask === task) {
      setEditingTask(null);
      setEditedActivity('');
    }
  };

  // EDIT ACTIVITY
  const saveEditedActivity = () => {
    const updatedName = editedActivity.trim();

    if (!updatedName) {
      showMessage(
        'Enter a name',
        'Activity name cannot be empty.'
      );
      return;
    }

    const exists = allTasks.some(
      (task) =>
        task.toLowerCase() === updatedName.toLowerCase() &&
        task !== editingTask
    );

    if (exists) {
      showMessage(
        'Already exists',
        'Another activity has this name.'
      );
      return;
    }

    const oldName = editingTask;

    setCustomTasks((previous) =>
      previous.map((task) =>
        task === oldName ? updatedName : task
      )
    );

    setCompletedTasksByDate((previous) => {
      const updated = {};

      Object.keys(previous).forEach((date) => {
        updated[date] = (previous[date] || []).map(
          (task) => task === oldName ? updatedName : task
        );
      });

      return updated;
    });

    setEditingTask(null);
    setEditedActivity('');
  };

  // NOTES
  const saveNote = (value) => {
    if (!selectedDateKey) return;

    setNotes((previous) => ({
      ...previous,
      [selectedDateKey]: value,
    }));
  };

  // DAILY STREAK
  const calculateDailyStreak = () => {
    let streak = 0;
    const checkDate = new Date();

    checkDate.setHours(0, 0, 0, 0);

    while (true) {
      const key = makeDateKey(
        checkDate.getFullYear(),
        checkDate.getMonth(),
        checkDate.getDate()
      );

      const tasks = completedTasksByDate[key] || [];

      if (tasks.length > 0) {
        streak++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        break;
      }
    }

    return streak;
  };

  React.useEffect(() => {
    setDailyStreak(calculateDailyStreak());
  }, [completedTasksByDate]);

  // WEEKLY PROGRESS
  const getWeeklyProgress = () => {
    let completed = 0;
    let total = 0;

    for (let i = 0; i < 7; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i);

      const key = makeDateKey(
        date.getFullYear(),
        date.getMonth(),
        date.getDate()
      );

      completed += (
        completedTasksByDate[key] || []
      ).length;

      total += allTasks.length;
    }

    return total === 0
      ? 0
      : Math.round((completed / total) * 100);
  };

  // MONTHLY PROGRESS
  const getMonthlyProgress = () => {
    const now = new Date();
    let completed = 0;

    for (let day = 1; day <= now.getDate(); day++) {
      const key = makeDateKey(
        now.getFullYear(),
        now.getMonth(),
        day
      );

      completed += (
        completedTasksByDate[key] || []
      ).length;
    }

    const total = now.getDate() * allTasks.length;

    return total === 0
      ? 0
      : Math.round((completed / total) * 100);
  };

  const weeklyProgress = getWeeklyProgress();
  const monthlyProgress = getMonthlyProgress();

  // AWARDS
  const dailyAward =
    selectedDate !== null &&
    completedTasks.length === allTasks.length &&
    allTasks.length > 0;

  const weeklyAward = (() => {
    if (!selectedDate) return false;

    const selected = new Date(
      currentYear,
      currentMonth,
      selectedDate
    );

    const start = new Date(selected);
    start.setDate(selected.getDate() - selected.getDay());

    for (let i = 0; i < 7; i++) {
      const date = new Date(start);
      date.setDate(start.getDate() + i);

      const key = makeDateKey(
        date.getFullYear(),
        date.getMonth(),
        date.getDate()
      );

      const tasks = completedTasksByDate[key] || [];

      if (tasks.length < allTasks.length) {
        return false;
      }
    }

    return allTasks.length > 0;
  })();

  const monthlyAward = (() => {
    if (!selectedDate) return false;

    for (let day = 1; day <= daysInMonth; day++) {
      const key = makeDateKey(
        currentYear,
        currentMonth,
        day
      );

      const tasks = completedTasksByDate[key] || [];

      if (tasks.length < allTasks.length) {
        return false;
      }
    }

    return allTasks.length > 0;
  })();

  // MONTH NAVIGATION
  const goToPreviousMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((year) => year - 1);
    } else {
      setCurrentMonth((month) => month - 1);
    }

    setSelectedDate(null);
  };

  const goToNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((year) => year + 1);
    } else {
      setCurrentMonth((month) => month + 1);
    }

    setSelectedDate(null);
  };

  // PASSWORD STRENGTH
  const checkPasswordStrength = (value) => {
    if (value.length < 6) {
      setPasswordStrength('Weak');
    } else if (value.length < 10) {
      setPasswordStrength('Medium');
    } else {
      setPasswordStrength('Strong');
    }
  };

  // LOGIN AND REGISTER
  const handleAuthentication = async () => {
    setAuthError('');
    setAuthMessage('');

    if (!email.trim() || !password) {
      setAuthError(
        'Please enter your email and password.'
      );
      return;
    }

    if (!isLogin && password !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }

    setAuthLoading(true);

    try {
      if (isLogin) {
        await signInWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );
      } else {
        await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );
      }

      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setPasswordStrength('');
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthLoading(false);
    }
  };

  // FORGOT PASSWORD
  const handlePasswordReset = async () => {
    setAuthError('');
    setAuthMessage('');

    if (!email.trim()) {
      setAuthError(
        'Please enter your email address first.'
      );
      return;
    }

    try {
      await sendPasswordResetEmail(
        auth,
        email.trim()
      );

      setAuthMessage(
        'Password reset email sent! Please check your inbox.'
      );
    } catch (error) {
      setAuthError(error.message);
    }
  };

  // LOGOUT
  const handleLogout = async () => {
    try {
      await signOut(auth);
      setSelectedDate(new Date().getDate());
      setShowProfile(false);
    } catch (error) {
      console.log('Logout error:', error);
    }
  };


  // DELETE ACCOUNT
  const handleDeleteAccount = async () => {
    if (!user || !deletePassword.trim()) {
      setDeleteError('Please enter your password.');
      return;
    }

    setIsDeletingAccount(true);
    setDeleteError('');

    try {
      // Verify password
      const credential = EmailAuthProvider.credential(
        user.email,
        deletePassword
      );

      await reauthenticateWithCredential(user, credential);

      // Stop calendar saving
      setIsDataLoaded(false);

      // Delete profile while user is authenticated
      await deleteDoc(
        doc(db, 'users', user.uid, 'profile', 'data')
      );

      // Delete calendar while user is authenticated
      await deleteDoc(
        doc(db, 'users', user.uid, 'calendar', 'data')
      );

      // Cancel reminders
      try {
        await cancelDailyReminder();
      } catch (error) {
        console.log('Reminder cancellation error:', error);
      }

      // Delete Authentication account last
      await deleteUser(user);

      setShowDeleteModal(false);
      setDeletePassword('');
      setDeleteError('');

    } catch (error) {
      console.log('Account deletion error:', error);

      if (
        error.code === 'auth/invalid-credential' ||
        error.code === 'auth/wrong-password'
      ) {
        setDeleteError('Incorrect password. Please try again.');
      } else {
        setDeleteError(
          'Account deletion failed. Please contact support.'
        );
      }
    } finally {
      setIsDeletingAccount(false);
    }
  };


  // SAVE PROFILE
  const handleSaveProfile = async () => {
    if (!displayName.trim()) {
      showMessage(
        'Name required',
        'Please enter your name.'
      );
      return;
    }

    try {
      const profileDoc = doc(
        db,
        'users',
        user.uid,
        'profile',
        'data'
      );

      await setDoc(profileDoc, {
        displayName: displayName.trim(),
        email: user.email,
      });

      setIsEditingProfile(false);

      showMessage(
        'Success',
        'Profile saved successfully!'
      );
    } catch (error) {
      console.log('Profile saving error:', error);

      showMessage(
        'Error',
        'Could not save your profile.'
      );
    }
  };

  // SAVE REMINDER
  const handleSetReminder = async () => {
    const hour = Number(reminderHour);
    const minute = Number(reminderMinute);

    if (
      reminderHour.trim() === '' ||
      reminderMinute.trim() === '' ||
      !Number.isInteger(hour) ||
      !Number.isInteger(minute) ||
      hour < 0 ||
      hour > 23 ||
      minute < 0 ||
      minute > 59
    ) {
      showMessage(
        'Invalid time',
        'Enter an hour from 0–23 and minute from 0–59.'
      );
      return;
    }

    try {
      await scheduleDailyReminder(hour, minute);

      if (user) {
        const userDoc = doc(
          db,
          'users',
          user.uid,
          'calendar',
          'data'
        );

        await setDoc(
          userDoc,
          {
            completedTasksByDate,
            customTasks,
            notes,
            reminderHour: String(hour),
            reminderMinute: String(minute),
          },
          { merge: true }
        );
      }

      setReminderHour(String(hour).padStart(2, '0'));
      setReminderMinute(String(minute).padStart(2, '0'));

      showMessage(
        'Reminder set',
        'Your daily reminder has been scheduled.'
      );
    } catch (error) {
      console.log('Reminder error:', error);

      showMessage(
        'Error',
        'Could not schedule your reminder.'
      );
    }
  };

  const handleCancelReminder = async () => {
    try {
      await cancelDailyReminder();

      showMessage(
        'Reminder cancelled',
        'Your daily reminder has been cancelled.'
      );
    } catch (error) {
      console.log('Reminder cancellation error:', error);
    }
  };

  // LOGIN SCREEN
  if (!user) {
    return (
      <View style={styles.loginContainer}>
        <StatusBar style="light" />

        <ScrollView
          contentContainerStyle={styles.loginContent}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.appTitle}>
            Achievement Calendar 🌟
          </Text>

          <View style={styles.loginCard}>
            <Text style={styles.loginTitle}>
              {isLogin ? 'Welcome Back!' : 'Create Account'}
            </Text>

            <Text style={styles.loginSubtitle}>
              {isLogin
                ? 'Continue your achievement journey.'
                : 'Start building your daily habits.'}
            </Text>

            <TextInput
              placeholder="Enter your email"
              placeholderTextColor="#FFFFFF"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              style={styles.loginInput}
            />

            <TextInput
              placeholder="Enter your password"
              placeholderTextColor="#FFFFFF"
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                checkPasswordStrength(value);
              }}
              secureTextEntry={!showPassword}
              style={styles.loginInput}
            />

            {!isLogin && password.length > 0 && (
              <Text
                style={[
                  styles.passwordStrength,
                  passwordStrength === 'Weak' && {
                    color: '#F87171',
                  },
                  passwordStrength === 'Medium' && {
                    color: '#FBBF24',
                  },
                  passwordStrength === 'Strong' && {
                    color: '#4ADE80',
                  },
                ]}
              >
                Password Strength: {passwordStrength}
              </Text>
            )}

            <Pressable
              onPress={() =>
                setShowPassword((previous) => !previous)
              }
            >
              <Text style={styles.showPassword}>
                {showPassword ? 'Hide Password' : 'Show Password'}
              </Text>
            </Pressable>

            {!isLogin && (
              <TextInput
                placeholder="Confirm your password"
                placeholderTextColor="#FFFFFF"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showPassword}
                style={styles.loginInput}
              />
            )}

            {authError !== '' && (
              <Text style={styles.errorText}>
                {authError}
              </Text>
            )}

            {authMessage !== '' && (
              <Text style={styles.successText}>
                {authMessage}
              </Text>
            )}

            <Pressable
              style={styles.primaryButton}
              onPress={handleAuthentication}
              disabled={authLoading}
            >
              <Text style={styles.buttonText}>
                {authLoading
                  ? 'Please wait...'
                  : isLogin
                  ? 'Login'
                  : 'Register'}
              </Text>
            </Pressable>

            {isLogin && (
              <Pressable onPress={handlePasswordReset}>
                <Text style={styles.forgotPassword}>
                  Forgot Password?
                </Text>
              </Pressable>
            )}

            <Pressable
              onPress={() => {
                setIsLogin((previous) => !previous);
                setAuthError('');
                setAuthMessage('');
                setPassword('');
                setConfirmPassword('');
                setPasswordStrength('');
              }}
            >
              <Text style={styles.switchAuth}>
                {isLogin
                  ? "Don't have an account? Register"
                  : 'Already have an account? Login'}
              </Text>
            </Pressable>
          </View>

          <Text style={styles.loginFooter}>
            Small steps. Big achievements. 🚀
          </Text>
        </ScrollView>
      </View>
    );
  }

  // MAIN DASHBOARD
  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.appTitle}>
          Achievement Calendar 🌟
        </Text>

        <Text style={styles.welcomeText}>
          Welcome, {displayName || user.email}
        </Text>

        {/* PROFILE */}
        <View style={styles.card}>
          <Pressable
            style={styles.primaryButton}
            onPress={() => setShowProfile((previous) => !previous)}
          >
            <Text style={styles.buttonText}>
              {showProfile ? 'Close Profile' : 'My Profile'}
            </Text>
          </Pressable>

          {showProfile && (
            <View style={styles.profileContent}>
              <Text style={styles.sectionTitle}>
                My Profile
              </Text>

              <Text style={styles.infoText}>
                Email: {user.email}
              </Text>

              <TextInput
                placeholder="Enter your name"
                placeholderTextColor="#D1D5DB"
                value={displayName}
                onChangeText={setDisplayName}
                editable={isEditingProfile}
                style={styles.input}
              />

              {isEditingProfile ? (
                <Pressable
                  style={styles.primaryButton}
                  onPress={handleSaveProfile}
                >
                  <Text style={styles.buttonText}>
                    Save Profile
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  style={styles.primaryButton}
                  onPress={() => setIsEditingProfile(true)}
                >
                  <Text style={styles.buttonText}>
                    Edit Profile
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </View>

        {/* STREAK */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            🔥 Daily Streak
          </Text>

          <Text style={styles.streakNumber}>
            {dailyStreak} Days
          </Text>

          <Text style={styles.infoText}>
            Keep completing activities every day!
          </Text>
        </View>

        {/* CALENDAR */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            My Calendar
          </Text>

          <View style={styles.monthNavigation}>
            <Pressable
              onPress={goToPreviousMonth}
              style={styles.navPressable}
            >
              <Text style={styles.navButton}>◀ Previous</Text>
            </Pressable>

            <Text style={styles.monthTitle}>
              {monthName} {currentYear}
            </Text>

            <Pressable
              onPress={goToNextMonth}
              style={styles.navPressable}
            >
              <Text style={styles.navButton}>Next ▶</Text>
            </Pressable>
          </View>

          <View style={styles.calendarGrid}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(
              (day) => (
                <Text key={day} style={styles.dayName}>
                  {day}
                </Text>
              )
            )}

            {Array.from({ length: firstDay }).map((_, index) => (
              <View
                key={`empty-${index}`}
                style={styles.dateBox}
              />
            ))}

            {Array.from(
              { length: daysInMonth },
              (_, index) => index + 1
            ).map((day) => {
              const key = makeDateKey(
                currentYear,
                currentMonth,
                day
              );

              const completed =
                completedTasksByDate[key] || [];
const isComplete =
  allTasks.length > 0 &&
  allTasks.every((task) =>
    completed.includes(task)
  );

              const isSelected = selectedDate === day;

              return (
                <Pressable
                  key={day}
                 style={[
  styles.dateBox,
  {
    backgroundColor: isComplete
      ? '#166534'
      : '#991B1B',
    borderRadius: 25,
  },
  isSelected && styles.selectedDate,
]}
                  onPress={() => setSelectedDate(day)}
                >
                  <Text style={styles.dateText}>
                    {day}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.legend}>
            <Text style={styles.legendText}>
              🟥 Pending
            </Text>
            <Text style={styles.legendText}>
              🟩 Completed
            </Text>
          </View>
        </View>

        {/* DAILY ACTIVITIES */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Daily Activities
          </Text>

          <Text style={styles.infoText}>
            Selected date: {selectedDate
              ? `${selectedDate} ${monthName} ${currentYear}`
              : 'Please select a date'}
          </Text>

          {allTasks.map((task) => {
            const isCompleted =
              completedTasks.includes(task);

            return (
              <View key={task} style={styles.taskRow}>
                {editingTask === task ? (
                  <View style={styles.editContainer}>
                    <TextInput
                      value={editedActivity}
                      onChangeText={setEditedActivity}
                      style={styles.editInput}
                      placeholder="Activity name"
                      placeholderTextColor="#D1D5DB"
                    />

                    <View style={styles.editButtons}>
                      <Pressable
                        style={styles.saveButton}
                        onPress={saveEditedActivity}
                      >
                        <Text style={styles.buttonText}>
                          Save
                        </Text>
                      </Pressable>

                      <Pressable
                        style={styles.cancelButton}
                        onPress={() => {
                          setEditingTask(null);
                          setEditedActivity('');
                        }}
                      >
                        <Text style={styles.buttonText}>
                          Cancel
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <>
                    <Pressable
                      style={styles.taskPressable}
                      onPress={() => toggleTask(task)}
                    >
                      <Text
                        style={[
                          styles.taskText,
                          isCompleted && styles.completedTaskText,
                        ]}
                      >
                        {isCompleted ? '☑ ' : '☐ '}
                        {task}
                      </Text>
                    </Pressable>

                    {!DEFAULT_TASKS.includes(task) && (
                      <View style={styles.taskActions}>
                        <Pressable
                          style={styles.iconButton}
                          onPress={() => {
                            setEditingTask(task);
                            setEditedActivity(task);
                          }}
                        >
                          <Text style={styles.iconText}>✏️</Text>
                        </Pressable>

                        <Pressable
                          style={styles.iconButton}
                          onPress={() => deleteActivity(task)}
                        >
                          <Text style={styles.iconText}>🗑️</Text>
                        </Pressable>
                      </View>
                    )}
                  </>
                )}
              </View>
            );
          })}

          <Text style={styles.progressText}>
            Daily Progress: {dailyProgress}%
          </Text>

          <View style={styles.progressBackground}>
            <View
              style={[
                styles.progressFill,
                { width: `${dailyProgress}%` },
              ]}
            />
          </View>

          {/* ADD ACTIVITY */}
          <Text style={styles.subTitle}>
            Add Your Own Activity
          </Text>

          <TextInput
            placeholder="Write your achievement"
            placeholderTextColor="#FFFFFF"
            value={newActivity}
            onChangeText={setNewActivity}
            style={styles.input}
          />

          <Pressable
            style={styles.primaryButton}
            onPress={addActivity}
          >
            <Text style={styles.buttonText}>
              + Add Activity
            </Text>
          </Pressable>
        </View>

        {/* NOTES */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            📝 Notes and Remarks
          </Text>

          <TextInput
            placeholder="Write your notes and remarks here..."
            placeholderTextColor="#FFFFFF"
            value={
              selectedDateKey
                ? notes[selectedDateKey] || ''
                : ''
            }
            onChangeText={saveNote}
            multiline
            style={styles.notesInput}
          />
        </View>

        {/* PROGRESS */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            📊 My Progress
          </Text>

          <Text style={styles.progressText}>
            Weekly Progress: {weeklyProgress}%
          </Text>

          <View style={styles.progressBackground}>
            <View
              style={[
                styles.progressFill,
                { width: `${weeklyProgress}%` },
              ]}
            />
          </View>

          <Text style={styles.progressText}>
            Monthly Progress: {monthlyProgress}%
          </Text>

          <View style={styles.progressBackground}>
            <View
              style={[
                styles.progressFill,
                { width: `${monthlyProgress}%` },
              ]}
            />
          </View>
        </View>

        {/* AWARDS */}
        {dailyAward && (
          <View style={styles.awardCard}>
            <Text style={styles.awardText}>
              🏆 DAILY STAR AWARD!
            </Text>
            <Text style={styles.infoText}>
              All activities completed for this day!
            </Text>
          </View>
        )}

        {weeklyAward && (
          <View style={styles.weeklyAwardCard}>
            <Text style={styles.weeklyAwardText}>
              🌟 WEEKLY CHAMPION!
            </Text>
            <Text style={styles.infoText}>
              You completed every activity this week!
            </Text>
          </View>
        )}

        {monthlyAward && (
          <View style={styles.monthlyAwardCard}>
            <Text style={styles.monthlyAwardText}>
              👑 MONTHLY CHAMPION!
            </Text>
            <Text style={styles.infoText}>
              Every day this month is complete!
            </Text>
          </View>
        )}

        {/* REMINDERS */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            ⏰ Daily Reminder
          </Text>

          <Text style={styles.infoText}>
            Enter your preferred reminder time (24-hour format).
          </Text>

          <View style={styles.reminderInputs}>
            <TextInput
              placeholder="Hour"
              placeholderTextColor="#FFFFFF"
              value={reminderHour}
              onChangeText={setReminderHour}
              keyboardType="numeric"
              maxLength={2}
              style={styles.timeInput}
            />

            <Text style={styles.timeColon}>:</Text>

            <TextInput
              placeholder="Minute"
              placeholderTextColor="#FFFFFF"
              value={reminderMinute}
              onChangeText={setReminderMinute}
              keyboardType="numeric"
              maxLength={2}
              style={styles.timeInput}
            />
          </View>

          <Pressable
            style={styles.primaryButton}
            onPress={handleSetReminder}
          >
            <Text style={styles.buttonText}>
              Set Daily Reminder
            </Text>
          </Pressable>

          <Pressable
            style={styles.cancelReminderButton}
            onPress={handleCancelReminder}
          >
            <Text style={styles.buttonText}>
              Cancel Daily Reminder
            </Text>
          </Pressable>
        </View>

        {/* LOGOUT */}
        <Pressable
          style={styles.logoutButton}
          onPress={handleLogout}
        >
          <Text style={styles.buttonText}>
            Logout
          </Text>
        </Pressable>

{/* DELETE ACCOUNT */}
<Pressable
  style={{
    backgroundColor: '#991B1B',
    padding: 15,
    borderRadius: 10,
    marginTop: 12,
    alignItems: 'center',
  }}
  onPress={() => {
    setDeletePassword('');
    setDeleteError('');
    setShowDeleteModal(true);
  }}
>
  <Text style={styles.buttonText}>
    Delete Account
  </Text>
</Pressable>


        <Text style={styles.footer}>
          Small steps. Big achievements. 🚀
        </Text>

      </ScrollView>

      {/* DELETE ACCOUNT MODAL */}
      <Modal
        visible={showDeleteModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowDeleteModal(false)}
      >
        <View style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.75)',
          justifyContent: 'center',
          padding: 20,
        }}>
          <View style={{
            backgroundColor: '#1F2937',
            padding: 22,
            borderRadius: 16,
          }}>
            <Text style={{
              color: '#F9FAFB',
              fontSize: 21,
              fontWeight: 'bold',
              marginBottom: 12,
            }}>
              Delete Account?
            </Text>

            <Text style={{
              color: '#D1D5DB',
              marginBottom: 15,
            }}>
              This will permanently delete your account and saved achievements.
              This action cannot be undone.
            </Text>

            <TextInput
              placeholder="Enter your password"
              placeholderTextColor="#9CA3AF"
              secureTextEntry
              value={deletePassword}
              onChangeText={setDeletePassword}
              style={{
                backgroundColor: '#374151',
                color: '#FFFFFF',
                padding: 13,
                borderRadius: 8,
                marginBottom: 12,
              }}
            />

            {deleteError ? (
              <Text style={{ color: '#F87171', marginBottom: 12 }}>
                {deleteError}
              </Text>
            ) : null}

            <Pressable
              disabled={isDeletingAccount}
              onPress={handleDeleteAccount}
              style={{
                backgroundColor: '#DC2626',
                padding: 14,
                borderRadius: 8,
                alignItems: 'center',
                marginBottom: 10,
              }}
            >
              <Text style={styles.buttonText}>
                {isDeletingAccount ? 'Deleting...' : 'Confirm Delete'}
              </Text>
            </Pressable>

            <Pressable
              disabled={isDeletingAccount}
              onPress={() => setShowDeleteModal(false)}
              style={{
                backgroundColor: '#4B5563',
                padding: 14,
                borderRadius: 8,
                alignItems: 'center',
              }}
            >
              <Text style={styles.buttonText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}


// STYLES
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#111827',
  },

  scrollContent: {
    padding: 15,
    paddingBottom: 120,
  },

  loginContainer: {
    flex: 1,
    backgroundColor: '#111827',
  },

  loginContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },

  appTitle: {
    fontSize: 27,
    fontWeight: 'bold',
    color: '#C4B5FD',
    textAlign: 'center',
    marginTop: 15,
    marginBottom: 20,
  },

  welcomeText: {
    fontSize: 17,
    color: '#F9FAFB',
    textAlign: 'center',
    marginBottom: 15,
  },

  loginCard: {
    backgroundColor: '#1F2937',
    padding: 22,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#4B5563',
  },

  loginTitle: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 10,
  },

  loginSubtitle: {
    color: '#D1D5DB',
    textAlign: 'center',
    marginBottom: 22,
    fontSize: 15,
  },

  loginInput: {
    backgroundColor: '#374151',
    color: '#FFFFFF',
    padding: 15,
    borderRadius: 10,
    marginBottom: 15,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#6B7280',
  },

  passwordStrength: {
    fontWeight: 'bold',
    marginBottom: 10,
  },

  showPassword: {
    textAlign: 'right',
    marginBottom: 15,
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 15,
  },

  forgotPassword: {
    textAlign: 'center',
    color: '#C4B5FD',
    fontWeight: 'bold',
    fontSize: 15,
    marginTop: 18,
    marginBottom: 15,
  },

  switchAuth: {
    textAlign: 'center',
    color: '#C4B5FD',
    fontWeight: 'bold',
    marginTop: 15,
  },

  errorText: {
    color: '#FCA5A5',
    marginBottom: 12,
    textAlign: 'center',
    fontWeight: 'bold',
  },

  successText: {
    color: '#86EFAC',
    marginBottom: 12,
    textAlign: 'center',
    fontWeight: 'bold',
  },

  loginFooter: {
    textAlign: 'center',
    color: '#A78BFA',
    fontWeight: 'bold',
    marginTop: 25,
  },

  card: {
    backgroundColor: '#1F2937',
    padding: 16,
    borderRadius: 15,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#374151',
  },

  sectionTitle: {
    fontSize: 21,
    fontWeight: 'bold',
    color: '#C4B5FD',
    marginBottom: 15,
    textAlign: 'center',
  },

  subTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#C4B5FD',
    marginTop: 20,
    marginBottom: 10,
  },

  infoText: {
    color: '#F9FAFB',
    fontSize: 15,
    marginBottom: 10,
    textAlign: 'center',
  },

  profileContent: {
    marginTop: 15,
  },

  input: {
    backgroundColor: '#374151',
    color: '#FFFFFF',
    padding: 13,
    borderRadius: 10,
    fontSize: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#6B7280',
  },

  primaryButton: {
    backgroundColor: '#7C3AED',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 8,
  },

  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 16,
    textAlign: 'center',
  },

  streakNumber: {
    fontSize: 32,
    color: '#FBBF24',
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 8,
  },

  monthNavigation: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
    gap: 5,
  },

  navPressable: {
    padding: 5,
  },

  navButton: {
    color: '#A78BFA',
    fontWeight: 'bold',
    fontSize: 13,
  },

  monthTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    textAlign: 'center',
    color: '#C4B5FD',
    flexShrink: 1,
  },

  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },

  dayName: {
    width: '14.2857%',
    textAlign: 'center',
    fontWeight: 'bold',
    color: '#C4B5FD',
    paddingVertical: 10,
    fontSize: 12,
  },

  dateBox: {
    width: '14.2857%',
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },

  dateText: {
    fontSize: 16,
    color: '#FFFFFF',
    fontWeight: 'bold',
  },

  greenDate: {
    backgroundColor: '#166534',
    borderRadius: 25,
  },

  redDate: {
    backgroundColor: '#991B1B',
    borderRadius: 25,
  },

  selectedDate: {
    borderWidth: 3,
    borderColor: '#FFFFFF',
    transform: [{ scale: 0.9 }],
    elevation: 5,
  },

  legend: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 15,
  },

  legendText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },

  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
    backgroundColor: '#374151',
    padding: 10,
    borderRadius: 10,
  },

  taskPressable: {
    flex: 1,
    paddingVertical: 5,
  },

  taskText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#F9FAFB',
    letterSpacing: 0.3,
  },

  completedTaskText: {
    color: '#86EFAC',
  },

  taskActions: {
    flexDirection: 'row',
  },

  iconButton: {
    padding: 7,
  },

  iconText: {
    fontSize: 18,
  },

  editContainer: {
    flex: 1,
    backgroundColor: '#1F2937',
    padding: 12,
    borderRadius: 12,
  },

  editInput: {
    backgroundColor: '#374151',
    color: '#FFFFFF',
    padding: 12,
    borderRadius: 8,
    fontSize: 16,
    marginBottom: 10,
  },

  editButtons: {
    flexDirection: 'row',
    gap: 10,
  },

  saveButton: {
    backgroundColor: '#16A34A',
    padding: 10,
    borderRadius: 8,
    flex: 1,
    alignItems: 'center',
  },

  cancelButton: {
    backgroundColor: '#6B7280',
    padding: 10,
    borderRadius: 8,
    flex: 1,
    alignItems: 'center',
  },

  progressText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 15,
    marginBottom: 8,
  },

  progressBackground: {
    height: 13,
    backgroundColor: '#374151',
    borderRadius: 10,
    overflow: 'hidden',
  },

  progressFill: {
    height: '100%',
    backgroundColor: '#8B5CF6',
    borderRadius: 10,
  },

  notesInput: {
    backgroundColor: '#374151',
    color: '#FFFFFF',
    padding: 15,
    borderRadius: 10,
    minHeight: 110,
    textAlignVertical: 'top',
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#6B7280',
  },

  awardCard: {
    backgroundColor: '#422006',
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginVertical: 10,
    borderWidth: 2,
    borderColor: '#F59E0B',
  },

  awardText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FCD34D',
    marginBottom: 5,
  },

  weeklyAwardCard: {
    backgroundColor: '#172554',
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginVertical: 10,
    borderWidth: 2,
    borderColor: '#3B82F6',
  },

  weeklyAwardText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#93C5FD',
    marginBottom: 5,
  },

  monthlyAwardCard: {
    backgroundColor: '#3B0764',
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginVertical: 10,
    borderWidth: 2,
    borderColor: '#A855F7',
  },

  monthlyAwardText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#D8B4FE',
    marginBottom: 5,
  },

  reminderInputs: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 12,
  },

  timeInput: {
    backgroundColor: '#374151',
    color: '#FFFFFF',
    padding: 13,
    width: 75,
    textAlign: 'center',
    borderRadius: 10,
    fontSize: 20,
    borderWidth: 1,
    borderColor: '#6B7280',
  },

  timeColon: {
    fontSize: 25,
    color: '#FFFFFF',
    marginHorizontal: 12,
    fontWeight: 'bold',
  },

  cancelReminderButton: {
    backgroundColor: '#6B7280',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
  },

  logoutButton: {
    backgroundColor: '#DC2626',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 5,
  },

  footer: {
    textAlign: 'center',
    color: '#A78BFA',
    fontWeight: 'bold',
    marginTop: 20,
    marginBottom: 30,
  },
});
